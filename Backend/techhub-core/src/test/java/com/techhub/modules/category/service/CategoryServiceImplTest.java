package com.techhub.modules.category.service;

import com.techhub.common.PageResponse;
import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.category.dto.response.CategoryAttributeResponse;
import com.techhub.modules.category.dto.response.PublicCategoryResponse;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.category.entity.CategoryAttribute;
import com.techhub.modules.category.enums.CategoryAttributeDataType;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.category.repository.CategoryAttributeRepository;
import com.techhub.modules.category.repository.CategoryRepository;
import com.techhub.modules.category.service.impl.CategoryServiceImpl;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Tests cho CategoryServiceImpl (GET /api/categories)")
class CategoryServiceImplTest {

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private CategoryAttributeRepository categoryAttributeRepository;

    @InjectMocks
    private CategoryServiceImpl categoryService;

    @Test
    @DisplayName("TC-01: Lấy danh mục thành công - Trả về PublicCategoryResponse phân trang trong 1 query")
    void getCategories_Success_ReturnActiveOnly() {
        UUID cat1Id = UUID.randomUUID();
        UUID cat2Id = UUID.randomUUID();

        Category cat1 = Category.builder()
                .id(cat1Id)
                .name("Bàn phím cơ")
                .description("Bàn phím cơ cao cấp")
                .status(CategoryStatus.ACTIVE)
                .build();

        Category cat2 = Category.builder()
                .id(cat2Id)
                .name("Laptop")
                .description("Laptop văn phòng & gaming")
                .status(CategoryStatus.ACTIVE)
                .build();

        Page<Category> page = new PageImpl<>(List.of(cat1, cat2), PageRequest.of(0, 10), 2);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(page);

        PageResponse<PublicCategoryResponse> result = categoryService.getCategories(0, 10);

        assertNotNull(result);
        assertEquals(2, result.content().size());
        assertEquals(1, result.totalPages());
        assertEquals(2, result.totalElements());
        assertTrue(result.last());

        PublicCategoryResponse r1 = result.content().get(0);
        assertEquals(cat1Id, r1.id());
        assertEquals("Bàn phím cơ", r1.name());
        assertEquals("Bàn phím cơ cao cấp", r1.description());

        PublicCategoryResponse r2 = result.content().get(1);
        assertEquals(cat2Id, r2.id());
        assertEquals("Laptop", r2.name());
        assertEquals("Laptop văn phòng & gaming", r2.description());
        verifyNoInteractions(categoryAttributeRepository);
    }

    @Test
    @DisplayName("TC-02: Trang rỗng - Trả về PageResponse content rỗng")
    void getCategories_EmptyPage_ReturnEmptyPageResponse() {
        Page<Category> emptyPage = new PageImpl<>(Collections.emptyList(), PageRequest.of(0, 10), 0);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(emptyPage);

        PageResponse<PublicCategoryResponse> result = categoryService.getCategories(0, 10);

        assertNotNull(result);
        assertTrue(result.content().isEmpty());
        assertEquals(0, result.totalElements());
        assertEquals(0, result.totalPages());
        verifyNoInteractions(categoryAttributeRepository);
    }

    @Test
    @DisplayName("TC-03: Luôn sắp xếp tăng dần theo bảng chữ cái (name ASC) kèm tie-breaker id ASC")
    void getCategories_AlwaysSortedByNameAscAndIdAsc() {
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        Page<Category> emptyPage = new PageImpl<>(Collections.emptyList(), PageRequest.of(0, 10), 0);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), pageableCaptor.capture()))
                .thenReturn(emptyPage);

        categoryService.getCategories(0, 10);

        Pageable captured = pageableCaptor.getValue();
        Sort.Order nameOrder = captured.getSort().getOrderFor("name");
        Sort.Order idOrder = captured.getSort().getOrderFor("id");
        assertNotNull(nameOrder);
        assertEquals(Sort.Direction.ASC, nameOrder.getDirection());
        assertNotNull(idOrder);
        assertEquals(Sort.Direction.ASC, idOrder.getDirection());
    }

    @Test
    @DisplayName("TC-04: Giới hạn tối đa 10 categories mỗi trang khi client truyền size > 10")
    void getCategories_SizeCappedAt10() {
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        Page<Category> emptyPage = new PageImpl<>(Collections.emptyList(), PageRequest.of(0, 10), 0);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), pageableCaptor.capture()))
                .thenReturn(emptyPage);

        categoryService.getCategories(0, 50);

        assertEquals(10, pageableCaptor.getValue().getPageSize());
    }

    @Test
    @DisplayName("TC-05: Tham số page âm hoặc size <= 0 được chuẩn hóa an toàn")
    void getCategories_NegativePageAndZeroSize_NormalizedSafely() {
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        Page<Category> emptyPage = new PageImpl<>(Collections.emptyList(), PageRequest.of(0, 1), 0);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), pageableCaptor.capture()))
                .thenReturn(emptyPage);

        categoryService.getCategories(-3, 0);

        assertEquals(0, pageableCaptor.getValue().getPageNumber());
        assertEquals(1, pageableCaptor.getValue().getPageSize());
    }

    @Test
    @DisplayName("TC-06: Tính đúng tổng số trang tối đa từ tổng số category và size=10")
    void getCategories_ComputesTotalPagesCorrectly() {
        List<Category> cats = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            cats.add(Category.builder().id(UUID.randomUUID()).name("Cat " + i).status(CategoryStatus.ACTIVE).build());
        }
        Page<Category> page = new PageImpl<>(cats, PageRequest.of(0, 10), 25);
        when(categoryRepository.findByStatusAndIsDeletedFalse(eq(CategoryStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(page);

        PageResponse<PublicCategoryResponse> result = categoryService.getCategories(0, 10);

        assertEquals(25, result.totalElements());
        assertEquals(3, result.totalPages());
        assertEquals(10, result.pageSize());
        assertFalse(result.last());
        verifyNoInteractions(categoryAttributeRepository);
    }

    // =========================================================================
    // Tests cho getCategoryAttributes (API 28: GET /api/categories/{id}/attributes)
    // =========================================================================

    @Test
    @DisplayName("TC-01: getCategoryAttributes_Success_ReturnAttributesList")
    void getCategoryAttributes_Success_ReturnAttributesList() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute attr1 = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("Dung lượng RAM")
                .dataType(CategoryAttributeDataType.SELECT)
                .options(List.of("8GB", "16GB", "32GB"))
                .sampleValue("16GB")
                .createdAt(LocalDateTime.now().minusHours(2))
                .updatedAt(LocalDateTime.now().minusHours(2))
                .build();

        CategoryAttribute attr2 = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("Card đồ họa (GPU)")
                .dataType(CategoryAttributeDataType.TEXT)
                .options(null)
                .sampleValue("RTX 4060")
                .createdAt(LocalDateTime.now().minusHours(1))
                .updatedAt(LocalDateTime.now().minusHours(1))
                .build();

        CategoryAttribute attr3 = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("Trọng lượng (kg)")
                .dataType(CategoryAttributeDataType.NUMBER)
                .options(Collections.emptyList())
                .sampleValue("1.4")
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(attr1, attr2, attr3));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertNotNull(result);
        assertEquals(3, result.size());

        CategoryAttributeResponse res1 = result.get(0);
        assertEquals("Dung lượng RAM", res1.name());
        assertEquals(CategoryAttributeDataType.SELECT, res1.dataType());
        assertEquals(List.of("8GB", "16GB", "32GB"), res1.options());
        assertEquals("16GB", res1.sampleValue());

        CategoryAttributeResponse res2 = result.get(1);
        assertEquals("Card đồ họa (GPU)", res2.name());
        assertEquals(CategoryAttributeDataType.TEXT, res2.dataType());
        assertNotNull(res2.options());
        assertTrue(res2.options().isEmpty(), "Options must default to empty list when null");

        CategoryAttributeResponse res3 = result.get(2);
        assertEquals("Trọng lượng (kg)", res3.name());
        assertEquals(CategoryAttributeDataType.NUMBER, res3.dataType());
        assertEquals("1.4", res3.sampleValue());
    }

    @Test
    @DisplayName("TC-02: getCategoryAttributes_CategoryNotFound_Throws404")
    void getCategoryAttributes_CategoryNotFound_Throws404() {
        UUID categoryId = UUID.randomUUID();
        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                categoryService.getCategoryAttributes(categoryId, null)
        );

        assertEquals(ErrorCode.CATEGORY_NOT_FOUND, ex.getErrorCode());
        verify(categoryAttributeRepository, never()).findByCategoryIdOrderByCreatedAtAsc(any());
    }

    @Test
    @DisplayName("TC-03: getCategoryAttributes_CategoryInactive_Throws400")
    void getCategoryAttributes_CategoryInactive_Throws400() {
        UUID categoryId = UUID.randomUUID();
        Category inactiveCategory = Category.builder()
                .id(categoryId)
                .name("Điện thoại cũ")
                .status(CategoryStatus.INACTIVE)
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(inactiveCategory));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                categoryService.getCategoryAttributes(categoryId, null)
        );

        assertEquals(ErrorCode.CATEGORY_INACTIVE, ex.getErrorCode());
        verify(categoryAttributeRepository, never()).findByCategoryIdOrderByCreatedAtAsc(any());
    }

    @Test
    @DisplayName("TC-04: getCategoryAttributes_NoAttributes_ReturnEmptyList")
    void getCategoryAttributes_NoAttributes_ReturnEmptyList() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Danh mục mới")
                .status(CategoryStatus.ACTIVE)
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(Collections.emptyList());

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertNotNull(result);
        assertTrue(result.isEmpty());
    }

    @Test
    @DisplayName("TC-05: getCategoryAttributes_NullOptions_SafelyReturnsEmptyList")
    void getCategoryAttributes_NullOptions_SafelyReturnsEmptyList() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute attr = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("CPU")
                .dataType(CategoryAttributeDataType.TEXT)
                .options(null)
                .sampleValue("Core i7")
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(attr));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertNotNull(result);
        assertEquals(1, result.size());
        assertNotNull(result.get(0).options());
        assertTrue(result.get(0).options().isEmpty());
    }

    @Test
    @DisplayName("TC-06: getCategoryAttributes_SelectType_ReturnsOptionsCorrectly")
    void getCategoryAttributes_SelectType_ReturnsOptionsCorrectly() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute attr = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("Dung lượng RAM")
                .dataType(CategoryAttributeDataType.SELECT)
                .options(List.of("8GB", "16GB", "32GB"))
                .sampleValue("16GB")
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(attr));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertEquals(1, result.size());
        assertEquals(3, result.get(0).options().size());
        assertTrue(result.get(0).options().contains("16GB"));
    }

    @Test
    @DisplayName("TC-07: getCategoryAttributes_VerifySortedByCreatedAtAsc")
    void getCategoryAttributes_VerifySortedByCreatedAtAsc() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(Collections.emptyList());

        categoryService.getCategoryAttributes(categoryId, null);

        verify(categoryAttributeRepository, times(1)).findByCategoryIdOrderByCreatedAtAsc(categoryId);
    }

    @Test
    @DisplayName("TC-08: getCategoryAttributes_SampleValueMappedCorrectly")
    void getCategoryAttributes_SampleValueMappedCorrectly() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute attr = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("Card đồ họa")
                .dataType(CategoryAttributeDataType.TEXT)
                .options(Collections.emptyList())
                .sampleValue("RTX 4060")
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(attr));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertEquals("RTX 4060", result.get(0).sampleValue());
    }

    @Test
    @DisplayName("TC-09: getCategoryAttributes_ZeroNPlusOne_QueryCountVerified")
    void getCategoryAttributes_ZeroNPlusOne_QueryCountVerified() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        List<CategoryAttribute> attributes = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            attributes.add(CategoryAttribute.builder()
                    .id(UUID.randomUUID())
                    .category(category)
                    .name("Attr " + i)
                    .dataType(CategoryAttributeDataType.TEXT)
                    .options(Collections.emptyList())
                    .sampleValue("Sample " + i)
                    .createdAt(LocalDateTime.now().plusMinutes(i))
                    .updatedAt(LocalDateTime.now().plusMinutes(i))
                    .build());
        }

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(attributes);

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertEquals(5, result.size());
        verify(categoryRepository, times(1)).findByIdAndIsDeletedFalse(categoryId);
        verify(categoryAttributeRepository, times(1)).findByCategoryIdOrderByCreatedAtAsc(categoryId);
    }

    @Test
    @DisplayName("TC-10: getCategoryAttributes_AllDataTypesSupported")
    void getCategoryAttributes_AllDataTypesSupported() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute textAttr = CategoryAttribute.builder()
                .id(UUID.randomUUID()).category(category).name("Brand")
                .dataType(CategoryAttributeDataType.TEXT).createdAt(LocalDateTime.now()).build();

        CategoryAttribute numAttr = CategoryAttribute.builder()
                .id(UUID.randomUUID()).category(category).name("Weight")
                .dataType(CategoryAttributeDataType.NUMBER).createdAt(LocalDateTime.now()).build();

        CategoryAttribute boolAttr = CategoryAttribute.builder()
                .id(UUID.randomUUID()).category(category).name("Touchscreen")
                .dataType(CategoryAttributeDataType.BOOLEAN).createdAt(LocalDateTime.now()).build();

        CategoryAttribute selectAttr = CategoryAttribute.builder()
                .id(UUID.randomUUID()).category(category).name("Color")
                .dataType(CategoryAttributeDataType.SELECT).options(List.of("Red", "Blue")).createdAt(LocalDateTime.now()).build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(textAttr, numAttr, boolAttr, selectAttr));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, null);

        assertEquals(4, result.size());
        assertEquals(CategoryAttributeDataType.TEXT, result.get(0).dataType());
        assertEquals(CategoryAttributeDataType.NUMBER, result.get(1).dataType());
        assertEquals(CategoryAttributeDataType.BOOLEAN, result.get(2).dataType());
        assertEquals(CategoryAttributeDataType.SELECT, result.get(3).dataType());
    }

    @Test
    @DisplayName("TC-11: getCategoryAttributes_FilterableOnlyTrue_ReturnsOnlyFilterableAttributes")
    void getCategoryAttributes_FilterableOnlyTrue_ReturnsOnlyFilterableAttributes() {
        UUID categoryId = UUID.randomUUID();
        Category category = Category.builder()
                .id(categoryId)
                .name("Laptop")
                .slug("laptop")
                .status(CategoryStatus.ACTIVE)
                .build();

        CategoryAttribute ramAttr = CategoryAttribute.builder()
                .id(UUID.randomUUID())
                .category(category)
                .name("RAM")
                .dataType(CategoryAttributeDataType.SELECT)
                .options(List.of("8GB", "16GB"))
                .isFilterable(true)
                .build();

        when(categoryRepository.findByIdAndIsDeletedFalse(categoryId)).thenReturn(Optional.of(category));
        when(categoryAttributeRepository.findByCategoryIdAndIsFilterableTrueOrderByCreatedAtAsc(categoryId))
                .thenReturn(List.of(ramAttr));

        List<CategoryAttributeResponse> result = categoryService.getCategoryAttributes(categoryId, true);

        assertEquals(1, result.size());
        assertEquals("RAM", result.get(0).name());
        assertTrue(result.get(0).isFilterable());
        verify(categoryAttributeRepository, times(1))
                .findByCategoryIdAndIsFilterableTrueOrderByCreatedAtAsc(categoryId);
        verify(categoryAttributeRepository, never()).findByCategoryIdOrderByCreatedAtAsc(any());
    }
}

