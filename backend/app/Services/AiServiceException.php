<?php

namespace App\Services;

use RuntimeException;

/**
 * Lỗi khi gọi dịch vụ AI đã được phân loại sẵn để Controller trả đúng mã HTTP cho Frontend (DY07).
 *   errorCode : ai_timeout | ai_unreachable | ai_rate_limited | ai_quota | ai_unavailable | ai_bad_image | ai_error
 *   httpStatus: 422 | 429 | 503 | 504
 * Thông điệp đã là tiếng Việt thân thiện, KHÔNG chứa API key hay chi tiết kỹ thuật nhạy cảm.
 */
class AiServiceException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $httpStatus = 503,
        public readonly ?int $retryAfter = null,
    ) {
        parent::__construct($message);
    }
}
