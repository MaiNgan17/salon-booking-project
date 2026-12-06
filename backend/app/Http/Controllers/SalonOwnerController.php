<?php

namespace App\Http\Controllers;

use App\Models\Salon;
use App\Models\Service;
use App\Models\Booking;
use App\Models\Stylist;
use App\Models\HairModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SalonOwnerController extends Controller
{
    // Xác định salon thuộc quyền quản lý
    private function getOwnedSalon(Request $request)
    {
        $request->validate([
            'salon_id' => 'nullable|integer'
        ]);

        $query = Salon::where(
            'owner_id',
            $request->user()->id
        );

        if ($request->filled('salon_id')) {
            return $query->findOrFail($request->salon_id);
        }

        return $query->orderBy('id')->firstOrFail();
    }

    // 1. Dashboard chủ salon
    public function dashboard(Request $request)
    {
        $salons = Salon::where(
            'owner_id',
            $request->user()->id
        )->get();

        $salonIds = $salons->pluck('id');

        $bookings = Booking::whereIn(
            'salon_id',
            $salonIds
        );

        return response()->json([
            'salons' => $salons,
            'total_bookings' => (clone $bookings)->count(),
            'pending_bookings' => (clone $bookings)
                ->where('status', 'pending')->count(),
            'confirmed_bookings' => (clone $bookings)
                ->where('status', 'confirmed')->count(),
            'completed_bookings' => (clone $bookings)
                ->where('status', 'completed')->count(),
            'cancelled_bookings' => (clone $bookings)
                ->where('status', 'cancelled')->count(),
            'completed_booking_value' => (clone $bookings)
                ->where('status', 'completed')
                ->sum('total_price'),
            'bookings' => (clone $bookings)
                ->with([
                    'user:id,full_name,phone',
                    'salon:id,name',
                    'stylist',
                    'services',
                    'voucher',
                    'payments'
                ])
                ->latest()
                ->paginate(20)
        ]);
    }

    // 2. Cập nhật thông tin salon
    public function updateSalon(Request $request)
    {
        $salon = $this->getOwnedSalon($request);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'address' => 'required|string|max:255',
            'district' => 'nullable|string|max:50',
            'phone' => 'nullable|string|max:20',
            'description' => 'nullable|string|max:5000',
            'opening_hours' => 'nullable|string|max:255',
            'salon_type' => 'required|in:nam,nu,unisex'
        ]);

        $salon->update($data);

        return response()->json([
            'message' => 'Cập nhật salon thành công.',
            'salon' => $salon
