package com.techhub.modules.payment.dto.response;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record VNPayCallbackResponse(
        boolean success,
        UUID paymentId,
        String transactionNo,
        BigDecimal amount,
        String bankCode,
        String orderInfo,
        String responseCode,
        String message,
        List<String> orderNumbers,
        String transactionType,
        boolean isTokenLink,
        String cardMask
) {
    public VNPayCallbackResponse(
            boolean success,
            UUID paymentId,
            String transactionNo,
            BigDecimal amount,
            String bankCode,
            String orderInfo,
            String responseCode,
            String message,
            List<String> orderNumbers
    ) {
        this(success, paymentId, transactionNo, amount, bankCode, orderInfo, responseCode, message, orderNumbers, "PAYMENT", false, null);
    }
}
