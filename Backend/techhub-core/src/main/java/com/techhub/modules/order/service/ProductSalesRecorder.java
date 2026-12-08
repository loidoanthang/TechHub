package com.techhub.modules.order.service;

import com.techhub.modules.order.entity.OrderItem;
import com.techhub.modules.order.repository.OrderItemRepository;
import com.techhub.modules.product.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class ProductSalesRecorder {

    private final OrderItemRepository orderItemRepository;
    private final ProductRepository productRepository;

    /**
     * Atomically increments soldCount for all products in a newly COMPLETED order.
     * Groups quantities by productId into a sorted TreeMap to prevent deadlocks
     * when multiple multi-item orders complete concurrently.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordCompletedOrderSales(UUID orderId) {
        if (orderId == null) {
            return;
        }
        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        if (items == null || items.isEmpty()) {
            return;
        }

        Map<UUID, Long> productQuantities = new TreeMap<>();
        for (OrderItem item : items) {
            if (item == null || item.getQuantity() <= 0
                    || item.getProductVariant() == null
                    || item.getProductVariant().getProduct() == null) {
                continue;
            }
            UUID productId = item.getProductVariant().getProduct().getId();
            if (productId != null) {
                productQuantities.merge(productId, (long) item.getQuantity(), Long::sum);
            }
        }

        for (Map.Entry<UUID, Long> entry : productQuantities.entrySet()) {
            productRepository.incrementSoldCount(entry.getKey(), entry.getValue());
        }
        log.debug("Recorded soldCount increments for order {}: {}", orderId, productQuantities);
    }
}
