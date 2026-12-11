package com.techhub.modules.cart.controller;

import com.techhub.common.ApiResponse;
import com.techhub.modules.cart.dto.request.AddToCartRequest;
import com.techhub.modules.cart.dto.request.CartPreviewRequest;
import com.techhub.modules.cart.dto.request.DeleteCartItemsRequest;
import com.techhub.modules.cart.dto.request.UpdateCartItemRequest;
import com.techhub.modules.cart.dto.response.CartCountResponse;
import com.techhub.modules.cart.dto.response.CartItemResponse;
import com.techhub.modules.cart.dto.response.CartPreviewResponse;
import com.techhub.modules.cart.dto.response.CartResponse;
import com.techhub.modules.cart.dto.response.RecentCartResponse;
import com.techhub.security.SecurityUtils;
import com.techhub.modules.cart.service.CartService;
import com.techhub.security.annotation.RequireActiveBuyer;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/cart")
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;

    @GetMapping
    @PreAuthorize("hasRole('BUYER')")
    public ApiResponse<CartResponse> getCart() {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CartResponse data = cartService.getCartDetails(currentUserId);
        return ApiResponse.success(data, "Cart details retrieved successfully", null);
    }

    @GetMapping("/count")
    @PreAuthorize("hasRole('BUYER')")
    public ApiResponse<CartCountResponse> getCartCount() {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CartCountResponse data = cartService.getCartCount(currentUserId);
        return ApiResponse.success(data, "Cart badge count retrieved successfully", null);
    }

    @GetMapping("/recent")
    @PreAuthorize("hasRole('BUYER')")
    public ApiResponse<RecentCartResponse> getRecentCartItems() {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        RecentCartResponse data = cartService.getRecentCartItems(currentUserId);
        return ApiResponse.success(data, "Recent cart items retrieved successfully", null);
    }

    @PostMapping("/items")
    @RequireActiveBuyer
    public ApiResponse<CartItemResponse> addToCart(@Valid @RequestBody AddToCartRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CartItemResponse data = cartService.addToCart(currentUserId, request);
        return ApiResponse.success(data, "Item added to cart successfully", null);
    }

    @PutMapping("/items/{itemId}")
    @RequireActiveBuyer
    public ApiResponse<CartItemResponse> updateCartItem(
            @PathVariable UUID itemId,
            @Valid @RequestBody UpdateCartItemRequest request
    ) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CartItemResponse data = cartService.updateCartItem(currentUserId, itemId, request);
        return ApiResponse.success(data, "Cart item quantity updated successfully", null);
    }

    @DeleteMapping("/items/{itemId}")
    @RequireActiveBuyer
    public ApiResponse<Void> deleteCartItem(@PathVariable UUID itemId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        cartService.deleteCartItem(currentUserId, itemId);
        return ApiResponse.success(null, "Cart item removed successfully", null);
    }

    @DeleteMapping("/items")
    @RequireActiveBuyer
    public ApiResponse<Void> deleteCartItems(@Valid @RequestBody DeleteCartItemsRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        cartService.deleteCartItems(currentUserId, request);
        return ApiResponse.success(null, "Cart items removed successfully", null);
    }

    @PostMapping("/preview")
    @PreAuthorize("hasRole('BUYER')")
    public ApiResponse<CartPreviewResponse> previewCart(@Valid @RequestBody CartPreviewRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CartPreviewResponse data = cartService.previewCart(currentUserId, request);
        return ApiResponse.success(data, "Cart preview calculated successfully", null);
    }
}
