package com.techhub.modules.cart.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

public record DeleteCartItemsRequest(
        @NotEmpty(message = "Cart item IDs cannot be empty")
        @Size(max = 50, message = "Cart item IDs cannot exceed 50")
        List<@NotNull(message = "Cart item ID cannot be null") UUID> cartItemIds
) {}
