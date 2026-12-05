package com.techhub.modules.category.controller;

import com.techhub.common.ApiResponse;
import com.techhub.common.PageResponse;
import com.techhub.modules.category.dto.response.CategoryAttributeResponse;
import com.techhub.modules.category.dto.response.PublicCategoryResponse;
import com.techhub.modules.category.service.CategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/categories")
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryService categoryService;

    @GetMapping
    public ApiResponse<PageResponse<PublicCategoryResponse>> getCategories(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PageResponse<PublicCategoryResponse> response = categoryService.getCategories(page, size);
        return ApiResponse.success(response, "Fetched categories successfully", null);
    }

    @GetMapping("/{id}/attributes")
    public ApiResponse<List<CategoryAttributeResponse>> getCategoryAttributes(@PathVariable UUID id) {
        List<CategoryAttributeResponse> response = categoryService.getCategoryAttributes(id);
        return ApiResponse.success(response, "Fetched category attributes successfully", null);
    }
}
