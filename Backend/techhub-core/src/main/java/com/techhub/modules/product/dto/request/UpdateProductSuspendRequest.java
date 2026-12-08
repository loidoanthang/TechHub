package com.techhub.modules.product.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateProductSuspendRequest(
        @NotNull(message = "Suspension status is required")
        Boolean isSuspended,

        @Size(max = 1000, message = "Suspension reason cannot exceed 1000 characters")
        String suspensionReason
) {
    public UpdateProductSuspendRequest(Boolean isSuspended) {
        this(isSuspended, null);
    }
}
