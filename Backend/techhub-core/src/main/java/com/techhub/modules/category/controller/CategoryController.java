package com.techhub.modules.category.controller;

import com.techhub.common.ApiResponse;
import com.techhub.common.PageResponse;
import com.techhub.modules.category.dto.response.CategoryAttributeResponse;
import com.techhub.modules.category.dto.response.PublicCategoryResponse;
import com.techhub.modules.category.service.CategoryService;
import com.techhub.modules.product.dto.response.ProductSummaryResponse;
import com.techhub.modules.product.service.ProductService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/categories")
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryService categoryService;
    private final ProductService productService;

    @GetMapping
    public ApiResponse<PageResponse<PublicCategoryResponse>> getCategories(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PageResponse<PublicCategoryResponse> response = categoryService.getCategories(page, size);
        return ApiResponse.success(response, "Fetched categories successfully", null);
    }

    @GetMapping("/{slug}")
    public ApiResponse<PageResponse<ProductSummaryResponse>> getCategoryProducts(
            @PathVariable String slug,
            @RequestParam(required = false) String brandName,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) List<String> specs,
            @RequestParam(defaultValue = "newest") String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PageResponse<ProductSummaryResponse> response = productService.getProductsByCategorySlug(
                slug, brandName, minPrice, maxPrice, specs, sortBy, page, size
        );
        return ApiResponse.success(response, "Fetched category products successfully", null);
    }

    @GetMapping("/{id}/attributes")
    public ApiResponse<List<CategoryAttributeResponse>> getCategoryAttributes(
            @PathVariable UUID id,
            @RequestParam(required = false) Boolean filterableOnly
    ) {
        List<CategoryAttributeResponse> response = categoryService.getCategoryAttributes(id, filterableOnly);
        return ApiResponse.success(response, "Fetched category attributes successfully", null);
    }
}
