package com.techhub.modules.order.service;

import com.techhub.modules.order.entity.OrderItem;
import com.techhub.modules.order.repository.OrderItemRepository;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.repository.ProductRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Tests cho ProductSalesRecorder (Cộng dồn soldCount khi Order COMPLETED)")
class ProductSalesRecorderTest {

    @Mock
    private OrderItemRepository orderItemRepository;

    @Mock
    private ProductRepository productRepository;

    @InjectMocks
    private ProductSalesRecorder productSalesRecorder;

    @Test
    @DisplayName("TC-01: Gom nhóm nhiều biến thể cùng Product và sort productId tăng dần chống Deadlock")
    void recordCompletedOrderSales_GroupsAndSortsDeterministically() {
        UUID orderId = UUID.randomUUID();
        UUID prodId1 = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID prodId2 = UUID.fromString("00000000-0000-0000-0000-000000000002");

        Product prod1 = Product.builder().id(prodId1).build();
        Product prod2 = Product.builder().id(prodId2).build();

        OrderItem item1 = OrderItem.builder()
                .productVariant(ProductVariant.builder().product(prod2).build())
                .quantity(2)
                .build();
        OrderItem item2 = OrderItem.builder()
                .productVariant(ProductVariant.builder().product(prod1).build())
                .quantity(3)
                .build();
        OrderItem item3 = OrderItem.builder()
                .productVariant(ProductVariant.builder().product(prod1).build())
                .quantity(4)
                .build();

        when(orderItemRepository.findByOrderId(orderId)).thenReturn(List.of(item1, item2, item3));

        productSalesRecorder.recordCompletedOrderSales(orderId);

        InOrder inOrder = inOrder(productRepository);
        inOrder.verify(productRepository).incrementSoldCount(prodId1, 7L);
        inOrder.verify(productRepository).incrementSoldCount(prodId2, 2L);
        verifyNoMoreInteractions(productRepository);
    }

    @Test
    @DisplayName("TC-02: Bỏ qua khi orderId null, không có item, hoặc item thiếu productVariant/quantity <= 0")
    void recordCompletedOrderSales_HandlesNullAndEmptySafely() {
        productSalesRecorder.recordCompletedOrderSales(null);
        verifyNoInteractions(orderItemRepository, productRepository);

        UUID orderId = UUID.randomUUID();
        when(orderItemRepository.findByOrderId(orderId)).thenReturn(Collections.emptyList());
        productSalesRecorder.recordCompletedOrderSales(orderId);
        verifyNoInteractions(productRepository);

        OrderItem invalidItem = OrderItem.builder().productVariant(null).quantity(2).build();
        OrderItem zeroQtyItem = OrderItem.builder()
                .productVariant(ProductVariant.builder().product(Product.builder().id(UUID.randomUUID()).build()).build())
                .quantity(0)
                .build();
        when(orderItemRepository.findByOrderId(orderId)).thenReturn(List.of(invalidItem, zeroQtyItem));
        productSalesRecorder.recordCompletedOrderSales(orderId);
        verifyNoInteractions(productRepository);
    }
}
