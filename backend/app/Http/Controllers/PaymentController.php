<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function checkout(Request $request, $id)
    {
        return $this->notImplemented();
    }

    public function createPayosPayment(Request $request, $id)
    {
        return $this->notImplemented();
    }

    public function payosReturn(Request $request)
    {
        return $this->notImplemented();
    }

    public function payosCancel(Request $request)
    {
        return $this->notImplemented();
    }

    public function payosWebhook(Request $request)
    {
        return $this->notImplemented();
    }

    private function notImplemented()
    {
        return response()->json([
            'message' => 'Chức năng thanh toán chưa được triển khai.'
        ], 501);
    }
}
