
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
    // 1. Thông tin đăng nhập
    public function showLogin()
    {
        return response()->json([
            'message' => 'Đăng nhập SalonBook',
            'csrf_token' => csrf_token(),
            'fields' => ['email', 'password']
        ]);
    }

    // 2. Xử lý đăng nhập
    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string'
        ]);

        $key = 'login:' . Str::lower($data['email'])
            . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Vui lòng thử lại sau.'
            ], 429);
        }

        $user = User::where('email', $data['email'])->first();
        $passwordMatches = false;

        if ($user) {
            try {
                $passwordMatches = Hash::check($request->password, $user->password_hash);
            } catch (RuntimeException) {
                // Hash không tương thích hoặc không hợp lệ: từ chối đăng nhập.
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

        $redirect = match ($user->role) {
            'admin' => route('admin.dashboard'),
            'salon_owner' => route('owner.dashboard'),
            'customer' => route('profile.index'),
            default => null
        };

        if ($redirect === null) {
            RateLimiter::hit($key, 60);

            return response()->json([
                'message' => 'Tài khoản không có vai trò hợp lệ.'
            ], 403);
        }

        // Giữ khả năng cập nhật hash khi cấu hình thuật toán/chi phí thay đổi.
        if (Hash::needsRehash($user->password_hash)) {
            $user->forceFill([
                'password_hash' => Hash::make($data['password'])
            ])->save();
        }

        Auth::login($user);

        $request->session()->regenerate();

        RateLimiter::clear($key);

        return response()->json([
            'message' => 'Đăng nhập thành công.',
            'user' => $user,
            'csrf_token' => csrf_token(),
            'redirect' => $redirect
        ]);
    }

    // 3. Thông tin đăng ký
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

    // 4. Xử lý đăng ký
    public function register(Request $request)
    {
        $data = $request->validate([
            'full_name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email',
            'phone' => 'nullable|string|max:20',
            'password' => 'required|string|min:8|confirmed|max:72'
        ]);

        $user = User::create([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'password_hash' => Hash::make($data['password']),
            'role' => 'customer',
            'status' => 'active'
        ]);

        Auth::login($user);

        $request->session()->regenerate();

        return response()->json([
            'message' => 'Đăng ký thành công.',
            'user' => $user,
            'csrf_token' => csrf_token()
        ], 201);
    }

    // 5. Đăng xuất
    public function logout(Request $request)
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Đăng xuất thành công.'
        ]);
    }

    // 6. Thông tin quên mật khẩu
    public function showForgotForm()
    {
        return response()->json([
            'message' => 'Khôi phục mật khẩu',
            'csrf_token' => csrf_token(),
            'fields' => ['email']
        ]);
    }

    // 7. Gửi liên kết đặt lại mật khẩu
    public function sendResetLink(Request $request)
    {
        $request->validate([
            'email' => 'required|email'
        ]);

        $key = 'reset-password:' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Vui lòng thử lại sau.'
            ], 429);
        }

        RateLimiter::hit($key, 60);

        Password::sendResetLink(
            $request->only('email')
        );

        return response()->json([
            'message' => 'Nếu email tồn tại, liên kết đặt lại mật khẩu sẽ được gửi.'
        ]);
    }

    // 8. Thông tin đặt lại mật khẩu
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

    // 9. Xử lý đặt lại mật khẩu
    public function resetPassword(Request $request)
    {
        $request->validate([
            'token' => 'required|string',
            'email' => 'required|email',
            'password' => 'required|min:8|max:72|confirmed'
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
                'message' => 'Đặt lại mật khẩu thành công.'
            ]);
        }

        return response()->json([
            'message' => __($status)
        ], 422);
    }
}
