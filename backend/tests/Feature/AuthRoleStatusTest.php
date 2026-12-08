<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Salon;
use App\Models\Service;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class AuthRoleStatusTest extends TestCase
{
    private string $password;

    protected function setUp(): void
    {
        parent::setUp();

        // Dừng trước mọi migration nếu không phải SQLite in-memory dành cho test.
        if (!app()->environment('testing')
            || config('database.default') !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
            || filled(config('database.connections.sqlite.url'))
            || config('session.driver') !== 'array'
            || config('cache.default') !== 'array') {
            throw new RuntimeException('Chỉ chạy test với SQLite :memory:, session/cache array.');
        }

        if (DB::connection()->getDriverName() !== 'sqlite'
            || DB::connection()->getDatabaseName() !== ':memory:') {
            throw new RuntimeException('Database test không phải SQLite in-memory.');
        }

        // Chỉ tạo bảng trong RAM, không reset hay seed database local.
        $this->assertSame(0, Artisan::call('migrate', ['--force' => true]));
        $this->password = Str::random(32);
    }

    private function makeUser(string $role = 'customer', string $status = 'active'): User
    {
        return User::create([
            'full_name' => 'Auth Feature Test',
            'email' => Str::uuid().'@example.test',
            'password_hash' => Hash::make($this->password),
            'role' => $role,
            'status' => $status,
        ]);
    }

    private function credentials(User $user): array
    {
        return ['email' => $user->email, 'password' => $this->password];
    }

    private function loginAndRestoreCookie(User $user): string
    {
        $this->postJson('/login', $this->credentials($user))->assertOk();
        $this->assertAuthenticatedAs($user, 'web');

        $sessionId = app('session')->getId();
        $this->withCookie(config('session.cookie'), $sessionId);

        // Bỏ guard đã cache để request tiếp theo đọc user từ session/database.
        Auth::forgetGuards();
        Auth::shouldUse('web');

        return $sessionId;
    }

    public function test_unknown_email_is_rejected(): void
    {
        $this->postJson('/login', [
            'email' => Str::uuid().'@example.test',
            'password' => $this->password,
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Email hoặc mật khẩu không chính xác.');

        $this->assertGuest('web');
    }

    public function test_wrong_password_is_rejected(): void
    {
        $user = $this->makeUser();
        $this->postJson('/login', [
            'email' => $user->email,
            'password' => $this->password.'wrong',
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Email hoặc mật khẩu không chính xác.');

        $this->assertGuest('web');
    }

    public static function missingFields(): array
    {
        return [['email'], ['password'], ['both']];
    }

    #[DataProvider('missingFields')]
    public function test_required_login_fields_are_validated(string $field): void
    {
        $user = $this->makeUser();
        $data = $this->credentials($user);
        $expected = $field === 'both' ? ['email', 'password'] : [$field];

        foreach ($expected as $name) {
            $data[$name] = '';
        }

        $this->postJson('/login', $data)
            ->assertUnprocessable()
            ->assertJsonValidationErrors($expected);

        $this->assertGuest('web');
    }

    public function test_locked_account_with_correct_password_is_rejected(): void
    {
        $user = $this->makeUser('customer', 'locked');
        $this->postJson('/login', $this->credentials($user))
            ->assertForbidden()
            ->assertJsonPath('message', 'Tài khoản đã bị khóa hoặc không còn hoạt động.');

        $this->assertGuest('web');
    }

    public function test_wrong_password_does_not_disclose_locked_status(): void
    {
        $user = $this->makeUser('customer', 'locked');
        $this->postJson('/login', [
            'email' => $user->email,
            'password' => $this->password.'wrong',
        ])->assertUnprocessable()
            ->assertJsonPath('message', 'Email hoặc mật khẩu không chính xác.');

        $this->assertGuest('web');
    }

    public static function roleDestinations(): array
    {
        return [
            'customer' => ['customer', 'profile.index'],
            'owner' => ['salon_owner', 'owner.dashboard'],
            'admin' => ['admin', 'admin.dashboard'],
        ];
    }

    #[DataProvider('roleDestinations')]
    public function test_active_roles_log_in_and_reach_correct_route(string $role, string $routeName): void
    {
        $user = $this->makeUser($role);
        $this->postJson('/login', $this->credentials($user))
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.role', $role)
            ->assertJsonPath('redirect', match ($role) {
    'customer' => '/profile.html',
    'salon_owner' => '/salon-owner.html',
    'admin' => '/admin-dashboard.html',
})
            ->assertJsonMissingPath('user.password_hash')
            ->assertJsonMissingPath('user.remember_token');

        $this->assertAuthenticatedAs($user, 'web');
        $sessionId = app('session')->getId();
        Auth::forgetGuards();
        Auth::shouldUse('web');
        $this->withCookie(config('session.cookie'), $sessionId)
            ->get(route($routeName), ['Accept' => 'application/json'])->assertOk();
    }

    public static function wrongRoleRoutes(): array
    {
        return [
            'customer cannot enter admin' => ['customer', '/admin/dashboard'],
            'customer cannot enter owner' => ['customer', '/owner/dashboard'],
            'owner cannot enter admin' => ['salon_owner', '/admin/dashboard'],
            'owner cannot enter customer' => ['salon_owner', '/profile'],
            'admin cannot enter customer' => ['admin', '/profile'],
            'admin cannot enter owner' => ['admin', '/owner/dashboard'],
        ];
    }

    #[DataProvider('wrongRoleRoutes')]
    public function test_wrong_role_cannot_access_protected_url(string $role, string $url): void
    {
        $user = $this->makeUser($role);
        $this->actingAs($user, 'web')->getJson($url)->assertForbidden();
    }

    public function test_guest_cannot_access_protected_url(): void
    {
        $this->getJson('/profile')->assertUnauthorized();
    }

    public function test_guest_browser_is_redirected_to_login(): void
    {
        $this->get('/owner/dashboard')->assertRedirect(route('login'));
    }

    public function test_invalid_role_is_rejected_even_with_correct_password(): void
    {
        // Migration hiện chỉ tạo CHECK role cho MySQL/MariaDB.
        // SQLite in-memory cho phép mô phỏng dữ liệu bất thường này.
        $user = $this->makeUser('invalid_role');
        $this->postJson('/login', $this->credentials($user))
            ->assertForbidden()
            ->assertJsonPath('message', 'Tài khoản không có vai trò hợp lệ.');

        $this->assertGuest('web');
    }

    public function test_invalid_status_is_rejected(): void
    {
        $user = $this->makeUser('customer', 'invalid_status');
        $this->postJson('/login', $this->credentials($user))->assertForbidden();
        $this->assertGuest('web');
    }

    public function test_session_is_regenerated_and_can_access_profile(): void
    {
        $user = $this->makeUser();
        $this->getJson('/login')->assertOk();
        $oldSessionId = app('session')->getId();
        $this->withCookie(config('session.cookie'), $oldSessionId);

        $this->post('/login', $this->credentials($user), ['Accept' => 'application/json'])->assertOk();
        $newSessionId = app('session')->getId();
        $this->assertNotSame($oldSessionId, $newSessionId);

        Auth::forgetGuards();
        Auth::shouldUse('web');
        $this->withCookie(config('session.cookie'), $newSessionId)
            ->get('/profile', ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('user.id', $user->id);
    }

    public function test_logout_invalidates_session(): void
    {
        $user = $this->makeUser();
        $oldSessionId = $this->loginAndRestoreCookie($user);

        $this->post('/logout', [], ['Accept' => 'application/json'])->assertOk();
        $this->assertGuest('web');
        $this->assertNotSame($oldSessionId, app('session')->getId());

        Auth::forgetGuards();
        Auth::shouldUse('web');
        $this->withCookie(config('session.cookie'), $oldSessionId)
            ->get('/profile', ['Accept' => 'application/json'])->assertUnauthorized();
    }

    public function test_existing_login_is_invalidated_when_database_account_is_locked(): void
    {
        $user = $this->makeUser();
        $oldSessionId = $this->loginAndRestoreCookie($user);

        // Mô phỏng cập nhật do Admin thực hiện ở một request khác.
        User::whereKey($user->id)->update(['status' => 'locked']);

        $this->get('/profile', ['Accept' => 'application/json'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Tài khoản đã bị khóa hoặc không còn hoạt động.');
        $this->assertGuest('web');
        $this->assertNotSame($oldSessionId, app('session')->getId());

        Auth::forgetGuards();
        Auth::shouldUse('web');
        $this->withCookie(config('session.cookie'), $oldSessionId)
            ->get('/profile', ['Accept' => 'application/json'])->assertUnauthorized();
    }

    public function test_admin_can_lock_and_unlock_user(): void
    {
        $admin = $this->makeUser('admin');
        $customer = $this->makeUser();
        $this->actingAs($admin, 'web');

        $this->patchJson('/admin/users/'.$customer->id.'/toggle')
            ->assertOk()->assertJsonPath('user.status', 'locked');
        $this->assertDatabaseHas('users', ['id' => $customer->id, 'status' => 'locked']);

        $this->patchJson('/admin/users/'.$customer->id.'/toggle')
            ->assertOk()->assertJsonPath('user.status', 'active');
        $this->assertDatabaseHas('users', ['id' => $customer->id, 'status' => 'active']);
    }

    public function test_admin_cannot_lock_own_account(): void
    {
        $admin = $this->makeUser('admin');
        $this->actingAs($admin, 'web')
            ->patchJson('/admin/users/'.$admin->id.'/toggle')->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $admin->id, 'status' => 'active']);
    }

    public function test_customer_cannot_toggle_an_account(): void
    {
        $customer = $this->makeUser();
        $target = $this->makeUser();
        $this->actingAs($customer, 'web')
            ->patchJson('/admin/users/'.$target->id.'/toggle')->assertForbidden();
        $this->assertDatabaseHas('users', ['id' => $target->id, 'status' => 'active']);
    }

    public function test_registration_hashes_password_and_forces_customer_active(): void
    {
        $email = Str::uuid().'@example.test';
        $this->postJson('/register', [
            'full_name' => 'New Test Customer',
            'email' => $email,
            'password' => $this->password,
            'password_confirmation' => $this->password,
            'role' => 'admin',
            'status' => 'locked',
        ])->assertCreated()
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonPath('user.status', 'active')
            ->assertJsonMissingPath('user.password_hash');

        $user = User::where('email', $email)->firstOrFail();
        $this->assertNotSame($this->password, $user->password_hash);
        $this->assertTrue(Hash::check($this->password, $user->password_hash));
        $this->assertAuthenticatedAs($user, 'web');
    }

    public function test_locked_account_cannot_access_authenticated_api(): void
    {
        $user = $this->makeUser('customer', 'locked');
        $this->actingAs($user, 'web')->getJson('/api/user')->assertForbidden();
    }

    public function test_existing_invalid_role_is_rejected(): void
    {
        $user = $this->makeUser('invalid_role');
        $this->actingAs($user, 'web')->getJson('/profile')->assertForbidden();
        $this->assertGuest('web');
    }

    public function test_customer_can_change_password_with_existing_hash(): void
    {
        $user = $this->makeUser();
        $newPassword = Str::random(32);
        $this->actingAs($user, 'web')->putJson('/profile/password', [
            'current_password' => $this->password,
            'password' => $newPassword,
            'password_confirmation' => $newPassword,
        ])->assertOk();

        $hash = $user->fresh()->password_hash;
        $this->assertTrue(Hash::check($newPassword, $hash));
        $this->assertFalse(Hash::check($this->password, $hash));
    }

    public function test_password_reset_writes_compatible_hash(): void
    {
        $user = $this->makeUser();
        $token = Password::createToken($user);
        $newPassword = Str::random(32);
        $this->postJson('/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => $newPassword,
            'password_confirmation' => $newPassword,
        ])->assertOk();

        $hash = $user->fresh()->password_hash;
        $this->assertTrue(Hash::check($newPassword, $hash));
        $this->assertFalse(Hash::check($this->password, $hash));
    }

    public function test_login_attempts_are_rate_limited(): void
    {
        $user = $this->makeUser();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/login', [
                'email' => $user->email,
                'password' => $this->password.'wrong',
            ])->assertUnprocessable();
        }

        $this->postJson('/login', $this->credentials($user))->assertStatus(429);
        $this->assertGuest('web');
    }

    public function test_owner_cannot_access_another_owners_resources(): void
    {
        $owner = $this->makeUser('salon_owner');
        $otherOwner = $this->makeUser('salon_owner');
        $customer = $this->makeUser();
        $owned = Salon::create([
            'owner_id' => $owner->id,
            'name' => 'Owned Salon',
            'address' => 'Test Address',
        ]);
        $other = Salon::create([
            'owner_id' => $otherOwner->id,
            'name' => 'Other Salon',
            'address' => 'Test Address',
        ]);
        $service = Service::create([
            'salon_id' => $other->id,
            'name' => 'Other Service',
            'price' => 100000,
            'duration' => 30,
        ]);
        $booking = Booking::create([
            'user_id' => $customer->id,
            'salon_id' => $other->id,
            'booking_date' => now()->addDay()->toDateString(),
            'start_time' => '10:00:00',
            'end_time' => '10:30:00',
            'status' => 'pending',
        ]);

        $this->actingAs($owner, 'web');
        $this->getJson('/owner/dashboard')->assertOk()
            ->assertJsonCount(1, 'salons')
            ->assertJsonPath('salons.0.id', $owned->id);
        $this->putJson('/owner/salon', ['salon_id' => $other->id])->assertNotFound();
        $this->postJson('/owner/services', ['salon_id' => $other->id])->assertNotFound();
        $this->putJson('/owner/services/'.$service->id, [])->assertNotFound();
        $this->deleteJson('/owner/services/'.$service->id)->assertNotFound();
        $this->postJson('/owner/stylists', ['salon_id' => $other->id])->assertNotFound();
        $this->postJson('/owner/hair-models', ['salon_id' => $other->id])->assertNotFound();
        $this->patchJson('/owner/bookings/'.$booking->id.'/status', ['status' => 'confirmed'])->assertNotFound();
        $this->assertDatabaseHas('services', ['id' => $service->id, 'name' => 'Other Service']);
        $this->assertDatabaseHas('bookings', ['id' => $booking->id, 'status' => 'pending']);
    }
}
