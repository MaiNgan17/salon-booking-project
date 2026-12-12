<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Auth\Events\PasswordReset;
use RuntimeException;

class AuthController extends Controller
{
    // TH02 - Thông tin đăng nhập
    public function showLogin()
    {
        return response()->json([
            'message' => 'Đăng nhập SalonBook',
            'csrf_token' => csrf_token(),
            'fields' => ['email', 'password']
        ]);
    }

    // TH02, TH03, TH05 - Đăng nhập và tạo Session
    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email|max:255',
            'password' => 'required|string|max:72'
        ]);

        $key = 'login:' . Str::lower($data['email'])
            . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Bạn đăng nhập quá nhiều lần. Vui lòng thử lại sau.'
            ], 429);
        }

        $user = User::where('email', $data['email'])->first();

        $passwordMatches = false;

        if ($user) {
            try {
                $passwordMatches = Hash::check(
                    $data['password'],
                    $user->password_hash
                );
            } catch (RuntimeException) {
                $passwordMatches = false;
            }
        }

        if (!$passwordMatches) {
            RateLimiter::hit($key, 60);

            return response()->json([
                'message' => 'Email hoặc mật khẩu không chính xác.'
            ], 422);
        }

        if ($user->status !== 'active') {
            RateLimiter::hit($key, 60);

            return response()->json([
                'message' => 'Tài khoản đã bị khóa hoặc không còn hoạt động.'
            ], 403);
        }

        // TH05 - Điều hướng theo vai trò trong database
        $redirect = match ($user->role) {
            'customer' => '/profile.html',
            'salon_owner' => '/salon-owner.html',
            'admin' => '/admin-dashboard.html',
            default => null
        };

        if ($redirect === null) {
            RateLimiter::hit($key, 60);

            return response()->json([
                'message' => 'Tài khoản không có vai trò hợp lệ.'
            ], 403);
        }

        if (Hash::needsRehash($user->password_hash)) {
            $user->forceFill([
                'password_hash' => Hash::make($data['password'])
            ])->save();
        }

        // TH03 - Tạo Session Laravel
        Auth::guard('web')->login($user);

        $request->session()->regenerate();

        RateLimiter::clear($key);

        return response()->json([
            'message' => 'Đăng nhập thành công.',
            'user' => $this->userData($user),
            'csrf_token' => csrf_token(),
            'redirect' => $redirect
        ])->header('Cache-Control', 'no-store');
    }

    // TH01 - Thông tin đăng ký
    public function showRegister()
    {
        return response()->json([
            'message' => 'Đăng ký tài khoản Customer',
            'csrf_token' => csrf_token(),
            'fields' => [
                'full_name',
                'email',
                'phone',
                'password',
                'password_confirmation'
            ]
        ]);
    }

    // TH01 - Đăng ký tài khoản Customer
    public function register(Request $request)
    {
        $data = $request->validate([
            'full_name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email',
            'phone' => 'nullable|string|max:20',
            'password' => 'required|string|min:8|max:72|confirmed'
        ], [
            'full_name.required' => 'Vui lòng nhập họ và tên.',
            'email.required' => 'Vui lòng nhập email.',
            'email.email' => 'Email không hợp lệ.',
            'email.unique' => 'Email này đã được đăng ký.',
            'password.required' => 'Vui lòng nhập mật khẩu.',
            'password.min' => 'Mật khẩu phải có ít nhất 8 ký tự.',
            'password.confirmed' => 'Mật khẩu xác nhận không khớp.'
        ]);

        // Không cho phép tự đăng ký Owner hoặc Admin
        $user = User::create([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'password_hash' => Hash::make($data['password']),
            'role' => 'customer',
            'status' => 'active'
        ]);

        Auth::guard('web')->login($user);

        $request->session()->regenerate();

        return response()->json([
            'message' => 'Đăng ký thành công.',
            'user' => $this->userData($user),
            'csrf_token' => csrf_token(),
            'redirect' => '/profile.html'
        ], 201)->header('Cache-Control', 'no-store');
    }

    // TH04 - Kiểm tra người dùng hiện tại
    public function me(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'authenticated' => false,
                'user' => null,
                'csrf_token' => csrf_token()
            ])->header('Cache-Control', 'no-store');
        }

        // TH13 - Kiểm tra trạng thái và vai trò tài khoản
        if (
            $user->status !== 'active' ||
            !in_array(
                $user->role,
                ['customer', 'salon_owner', 'admin'],
                true
            )
        ) {
            Auth::guard('web')->logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json([
                'authenticated' => false,
                'user' => null,
                'message' => 'Tài khoản đã bị khóa hoặc không hợp lệ.',
                'csrf_token' => csrf_token()
            ], 403)->header('Cache-Control', 'no-store');
        }

        return response()->json([
            'authenticated' => true,
            'user' => $this->userData($user),
            'csrf_token' => csrf_token()
        ])->header('Cache-Control', 'no-store');
    }

    // TH06 - Đăng xuất và hủy Session
    public function logout(Request $request)
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Đăng xuất thành công.',
            'csrf_token' => csrf_token(),
            'redirect' => '/auth.html'
        ])->header('Cache-Control', 'no-store');
    }

    // TH07 - Thông tin quên mật khẩu
    public function showForgotForm()
    {
        return response()->json([
            'message' => 'Khôi phục mật khẩu',
            'csrf_token' => csrf_token(),
            'fields' => ['email']
        ]);
    }

    // TH07 - Gửi liên kết đặt lại mật khẩu
    public function sendResetLink(Request $request)
    {
        $request->validate([
            'email' => 'required|email|max:255'
        ]);

        $key = 'reset-password:' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
            ], 429);
        }

        RateLimiter::hit($key, 60);

        try {
            Password::sendResetLink(
                $request->only('email')
            );
        } catch (\Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Dịch vụ email hiện không khả dụng.'
            ], 503);
        }

        return response()->json([
            'message' => 'Nếu email tồn tại, hệ thống sẽ xử lý yêu cầu đặt lại mật khẩu.'
        ]);
    }

    // TH07 - Thông tin đặt lại mật khẩu
    public function showResetForm(Request $request, $token)
    {
        return response()->json([
            'message' => 'Đặt lại mật khẩu',
            'csrf_token' => csrf_token(),
            'fields' => [
                'email',
                'token',
                'password',
                'password_confirmation'
            ]
        ]);
    }

    // TH07 - Xử lý đặt lại mật khẩu
    public function resetPassword(Request $request)
    {
        $request->validate([
            'token' => 'required|string',
            'email' => 'required|email|max:255',
            'password' => 'required|string|min:8|max:72|confirmed'
        ]);

        $status = Password::reset(
            $request->only(
                'email',
                'password',
                'password_confirmation',
                'token'
            ),
            function (User $user, string $password) {
                $user->forceFill([
                    'password_hash' => Hash::make($password)
                ]);

                $user->setRememberToken(Str::random(60));

                $user->save();

                event(new PasswordReset($user));
            }
        );

        if ($status === Password::PASSWORD_RESET) {
            return response()->json([
                'message' => 'Đặt lại mật khẩu thành công.',
                'redirect' => '/auth.html'
            ]);
        }

        return response()->json([
            'message' => __($status)
        ], 422);
    }

    // Chỉ trả về dữ liệu tài khoản cần thiết cho Frontend
    private function userData(User $user): array
    {
        return [
            'id' => $user->id,
            'full_name' => $user->full_name,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
            'status' => $user->status,
            'avatar_url' => $user->avatar_path
                ? asset('storage/' . $user->avatar_path)
                : null
        ];
    }
}