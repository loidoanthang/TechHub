package com.techhub.integration;

import com.techhub.common.VNPayUtils;
import com.techhub.config.properties.VNPayProperties;
import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.cart.entity.Cart;
import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.cart.repository.CartItemRepository;
import com.techhub.modules.cart.repository.CartRepository;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.category.repository.CategoryRepository;
import com.techhub.modules.order.dto.request.CancelOrderRequest;
import com.techhub.modules.order.dto.request.CreateReturnRequest;
import com.techhub.modules.order.dto.request.PlaceOrderRequest;
import com.techhub.modules.order.dto.request.ProcessReturnRequest;
import com.techhub.modules.order.dto.response.PlaceOrderResponse;
import com.techhub.modules.order.entity.Order;
import com.techhub.modules.order.entity.OrderItem;
import com.techhub.modules.order.entity.ReturnRequest;
import com.techhub.modules.order.enums.CancellationReasonCode;
import com.techhub.modules.order.enums.OrderStatus;
import com.techhub.modules.order.enums.ReturnRequestStatus;
import com.techhub.modules.order.repository.OrderItemRepository;
import com.techhub.modules.order.repository.OrderRepository;
import com.techhub.modules.order.repository.ReturnRequestRepository;
import com.techhub.modules.order.service.CheckoutService;
import com.techhub.modules.order.service.OrderService;
import com.techhub.modules.order.service.ReturnRequestService;
import com.techhub.modules.order.service.SellerOrderService;
import com.techhub.modules.product.service.SellerProductService;
import com.techhub.modules.payment.entity.Payment;
import com.techhub.modules.payment.entity.RefundTransaction;
import com.techhub.modules.payment.enums.PaymentInfoStatus;
import com.techhub.modules.payment.enums.PaymentMethod;
import com.techhub.modules.payment.enums.PaymentStatus;
import com.techhub.modules.payment.repository.PaymentRepository;
import com.techhub.modules.payment.repository.RefundTransactionRepository;
import com.techhub.modules.payment.service.VNPayService;
import com.techhub.modules.product.dto.request.CreateProductImageRequest;
import com.techhub.modules.product.dto.request.UpdateProductRequest;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVariantStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.product.repository.ProductRepository;
import com.techhub.modules.product.repository.ProductVariantRepository;
import com.techhub.modules.seller.dto.request.UpdateSellerOrderStatusRequest;
import com.techhub.modules.seller.dto.request.WithdrawalRequest;
import com.techhub.modules.seller.entity.Seller;
import com.techhub.modules.seller.enums.SellerVerificationStatus;
import com.techhub.modules.seller.repository.SellerPayoutRequestRepository;
import com.techhub.modules.seller.repository.SellerRepository;
import com.techhub.modules.seller.repository.SellerWalletTransactionRepository;
import com.techhub.modules.seller.service.SellerWalletService;
import com.techhub.modules.shipping.entity.ShippingOption;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.shop.dto.request.ShopOrderRequest;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.shop.enums.ShopStatus;
import com.techhub.modules.shop.repository.ShopRepository;
import com.techhub.modules.user.entity.Address;
import com.techhub.modules.user.entity.User;
import com.techhub.modules.user.entity.UserPaymentInfo;
import com.techhub.modules.user.enums.AddressLabel;
import com.techhub.modules.user.enums.Role;
import com.techhub.modules.user.enums.UserStatus;
import com.techhub.modules.user.repository.AddressRepository;
import com.techhub.modules.user.repository.UserPaymentInfoRepository;
import com.techhub.modules.user.repository.UserRepository;
import com.techhub.modules.user.service.UserPaymentInfoService;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherStatus;
import com.techhub.modules.voucher.enums.VoucherType;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import com.techhub.task.OrderEscrowScheduledTasks;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.security.oauth2.client.registration.google.client-id=test-google-client-id",
        "spring.security.oauth2.client.registration.google.client-secret=test-google-client-secret",
        "vnpay.tmn-code=TESTTMN1",
        "vnpay.hash-secret=TESTSECRETKEY1234567890ABCDEFGH",
        "vnpay.pay-url=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
        "vnpay.return-url=http://localhost:3000/checkout/payment-callback",
        "vnpay.api-url=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction"
})
@ActiveProfiles("test")
class TechHubCriticalFlowsIntegrationTest {

    @Autowired private CheckoutService checkoutService;
    @Autowired private OrderService orderService;
    @Autowired private SellerOrderService sellerOrderService;
    @Autowired private SellerProductService sellerProductService;
    @Autowired private ReturnRequestService returnRequestService;
    @Autowired private SellerWalletService sellerWalletService;
    @Autowired private VNPayService vnPayService;
    @Autowired private UserPaymentInfoService userPaymentInfoService;
    @Autowired private OrderEscrowScheduledTasks escrowTasks;
    @Autowired private VNPayProperties vnPayProperties;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private EntityManager entityManager;

    @Autowired private UserRepository userRepository;
    @Autowired private AddressRepository addressRepository;
    @Autowired private SellerRepository sellerRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ShippingOptionRepository shippingOptionRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ProductVariantRepository productVariantRepository;
    @Autowired private CartRepository cartRepository;
    @Autowired private CartItemRepository cartItemRepository;
    @Autowired private VoucherRepository voucherRepository;
    @Autowired private VoucherRedemptionRepository voucherRedemptionRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private OrderItemRepository orderItemRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private RefundTransactionRepository refundTransactionRepository;
    @Autowired private ReturnRequestRepository returnRequestRepository;
    @Autowired private SellerWalletTransactionRepository sellerWalletTransactionRepository;
    @Autowired private SellerPayoutRequestRepository sellerPayoutRequestRepository;
    @Autowired private UserPaymentInfoRepository userPaymentInfoRepository;

    private final List<UUID> createdUserIds = new ArrayList<>();
    private final List<UUID> createdCategoryIds = new ArrayList<>();

    @AfterEach
    void cleanUpTestFixtures() {
        if (createdUserIds.isEmpty() && createdCategoryIds.isEmpty()) {
            return;
        }
        transactionTemplate.executeWithoutResult(status -> {
            if (!createdUserIds.isEmpty()) {
                List<UUID> sellerIds = entityManager.createQuery(
                                "SELECT s.id FROM Seller s WHERE s.user.id IN :uids", UUID.class)
                        .setParameter("uids", createdUserIds).getResultList();
                List<UUID> shopIds = sellerIds.isEmpty() ? List.of() : entityManager.createQuery(
                                "SELECT sh.id FROM Shop sh WHERE sh.seller.id IN :sids", UUID.class)
                        .setParameter("sids", sellerIds).getResultList();
                List<UUID> orderIds = entityManager.createQuery(
                                "SELECT o.id FROM Order o WHERE o.user.id IN :uids" +
                                        (shopIds.isEmpty() ? "" : " OR o.shop.id IN :sids"), UUID.class)
                        .setParameter("uids", createdUserIds)
                        .setParameter(shopIds.isEmpty() ? "uids" : "sids", shopIds.isEmpty() ? createdUserIds : shopIds)
                        .getResultList();
                List<UUID> paymentIds = entityManager.createQuery(
                                "SELECT p.id FROM Payment p WHERE p.user.id IN :uids", UUID.class)
                        .setParameter("uids", createdUserIds).getResultList();

                if (!orderIds.isEmpty()) {
                    entityManager.createQuery("DELETE FROM RefundTransaction rt WHERE rt.order.id IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM ReturnRequest r WHERE r.order.id IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM CancellationRequest c WHERE c.order.id IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM VoucherRedemption vr WHERE vr.orderId IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM OrderItem oi WHERE oi.order.id IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM Order o WHERE o.id IN :oids")
                            .setParameter("oids", orderIds).executeUpdate();
                }
                if (!paymentIds.isEmpty()) {
                    entityManager.createQuery("DELETE FROM RefundTransaction rt WHERE rt.payment.id IN :pids")
                            .setParameter("pids", paymentIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM Payment p WHERE p.id IN :pids")
                            .setParameter("pids", paymentIds).executeUpdate();
                }
                if (!sellerIds.isEmpty()) {
                    entityManager.createQuery("DELETE FROM SellerWalletTransaction sw WHERE sw.seller.id IN :sids")
                            .setParameter("sids", sellerIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM SellerPayoutRequest sp WHERE sp.seller.id IN :sids")
                            .setParameter("sids", sellerIds).executeUpdate();
                }
                entityManager.createQuery("DELETE FROM CartItem ci WHERE ci.cart.user.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
                entityManager.createQuery("DELETE FROM Cart c WHERE c.user.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
                entityManager.createQuery("DELETE FROM UserPaymentInfo up WHERE up.user.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
                entityManager.createQuery("DELETE FROM Address a WHERE a.user.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
                if (!shopIds.isEmpty()) {
                    entityManager.createQuery("DELETE FROM Voucher v WHERE v.shop.id IN :sids")
                            .setParameter("sids", shopIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM ShippingOption so WHERE so.shop.id IN :sids")
                            .setParameter("sids", shopIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM ProductVariant pv WHERE pv.product.shop.id IN :sids")
                            .setParameter("sids", shopIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM Product p WHERE p.shop.id IN :sids")
                            .setParameter("sids", shopIds).executeUpdate();
                    entityManager.createQuery("DELETE FROM Shop sh WHERE sh.id IN :sids")
                            .setParameter("sids", shopIds).executeUpdate();
                }
                if (!sellerIds.isEmpty()) {
                    entityManager.createQuery("DELETE FROM Seller s WHERE s.id IN :sids")
                            .setParameter("sids", sellerIds).executeUpdate();
                }
                entityManager.createQuery("DELETE FROM Notification n WHERE n.user.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
                entityManager.createQuery("DELETE FROM User u WHERE u.id IN :uids")
                        .setParameter("uids", createdUserIds).executeUpdate();
            }
            if (!createdCategoryIds.isEmpty()) {
                entityManager.createQuery("DELETE FROM Category c WHERE c.id IN :cids")
                        .setParameter("cids", createdCategoryIds).executeUpdate();
            }
        });
        createdUserIds.clear();
        createdCategoryIds.clear();
    }

    // ==================== HELPERS ====================

    private record TestWorld(
            User buyer1, Address addr1, Cart cart1,
            User buyer2, Address addr2, Cart cart2,
            User sellerUser1, Seller seller1, Shop shop1,
            User sellerUser2, Seller seller2, Shop shop2,
            Category category,
            Product product1, ProductVariant variant1,
            Product product2, ProductVariant variant2
    ) {}

    private TestWorld createTestWorld(int stock1, int stock2, BigDecimal seller1Balance) {
        return transactionTemplate.execute(status -> {
            String tag = UUID.randomUUID().toString().substring(0, 8);

            User b1 = createUser("b1-" + tag + "@it.techhub.vn", Set.of(Role.BUYER));
            Address a1 = createAddress(b1);
            Cart c1 = cartRepository.saveAndFlush(Cart.builder().user(b1).build());

            User b2 = createUser("b2-" + tag + "@it.techhub.vn", Set.of(Role.BUYER));
            Address a2 = createAddress(b2);
            Cart c2 = cartRepository.saveAndFlush(Cart.builder().user(b2).build());

            User su1 = createUser("s1-" + tag + "@it.techhub.vn", Set.of(Role.BUYER, Role.SELLER));
            Seller sel1 = sellerRepository.saveAndFlush(Seller.builder()
                    .user(su1).sellerName("seller-one-" + tag)
                    .verificationStatus(SellerVerificationStatus.APPROVED)
                    .bankName("Vietcombank").bankAccountNumber("101010" + tag).bankAccountHolder("SELLER ONE")
                    .balance(seller1Balance).build());
            Shop sh1 = shopRepository.saveAndFlush(Shop.builder()
                    .seller(sel1).name("Shop One " + tag).status(ShopStatus.ACTIVE).build());
            shippingOptionRepository.saveAndFlush(ShippingOption.builder()
                    .shop(sh1).name("Standard").shippingFee(BigDecimal.valueOf(30000)).isActive(true).build());

            User su2 = createUser("s2-" + tag + "@it.techhub.vn", Set.of(Role.BUYER, Role.SELLER));
            Seller sel2 = sellerRepository.saveAndFlush(Seller.builder()
                    .user(su2).sellerName("seller-two-" + tag)
                    .verificationStatus(SellerVerificationStatus.APPROVED)
                    .bankName("Techcombank").bankAccountNumber("202020" + tag).bankAccountHolder("SELLER TWO")
                    .balance(BigDecimal.ZERO).build());
            Shop sh2 = shopRepository.saveAndFlush(Shop.builder()
                    .seller(sel2).name("Shop Two " + tag).status(ShopStatus.ACTIVE).build());
            shippingOptionRepository.saveAndFlush(ShippingOption.builder()
                    .shop(sh2).name("Standard").shippingFee(BigDecimal.valueOf(25000)).isActive(true).build());

            Category cat = categoryRepository.saveAndFlush(Category.builder()
                    .name("IT Cat " + tag).status(CategoryStatus.ACTIVE).isDeleted(false).build());
            createdCategoryIds.add(cat.getId());

            Product p1 = productRepository.saveAndFlush(Product.builder()
                    .shop(sh1).category(cat).name("IT Laptop " + tag).brandName("TechBrand")
                    .slug("it-laptop-" + tag)
                    .approvalStatus(ProductApprovalStatus.APPROVED)
                    .visibilityStatus(ProductVisibilityStatus.PUBLISHED)
                    .isDeleted(false).build());
            ProductVariant v1 = productVariantRepository.saveAndFlush(ProductVariant.builder()
                    .product(p1).variantName("Default").sku("SKU1-" + tag)
                    .price(BigDecimal.valueOf(1000000)).stockQuantity(stock1)
                    .status(ProductVariantStatus.ACTIVE).isDeleted(false).build());

            Product p2 = productRepository.saveAndFlush(Product.builder()
                    .shop(sh2).category(cat).name("IT Mouse " + tag).brandName("TechBrand")
                    .slug("it-mouse-" + tag)
                    .approvalStatus(ProductApprovalStatus.APPROVED)
                    .visibilityStatus(ProductVisibilityStatus.PUBLISHED)
                    .isDeleted(false).build());
            ProductVariant v2 = productVariantRepository.saveAndFlush(ProductVariant.builder()
                    .product(p2).variantName("Default").sku("SKU2-" + tag)
                    .price(BigDecimal.valueOf(500000)).stockQuantity(stock2)
                    .status(ProductVariantStatus.ACTIVE).isDeleted(false).build());

            return new TestWorld(b1, a1, c1, b2, a2, c2, su1, sel1, sh1, su2, sel2, sh2, cat, p1, v1, p2, v2);
        });
    }

    private User createUser(String email, Set<Role> roles) {
        User u = new User();
        u.setEmail(email);
        u.setPassword("hashed-pass");
        u.setFirstName("Test");
        u.setLastName("User");
        u.setPhone("0900" + UUID.randomUUID().toString().substring(0, 6));
        u.setStatus(UserStatus.ACTIVE);
        u.setEmailVerified(true);
        u.setRoles(new HashSet<>(roles));
        User saved = userRepository.saveAndFlush(u);
        createdUserIds.add(saved.getId());
        return saved;
    }

    private Address createAddress(User u) {
        return addressRepository.saveAndFlush(Address.builder()
                .user(u).label(AddressLabel.HOME).recipientName("Test Buyer")
                .phone("0901112223").province("Ho Chi Minh").district("District 1")
                .ward("Ben Nghe").streetAddress("123 Le Loi").isDefault(true).build());
    }

    private CartItem addCartItem(Cart cart, Product product, ProductVariant variant, int qty) {
        return transactionTemplate.execute(s -> cartItemRepository.saveAndFlush(CartItem.builder()
                .cart(cart).product(product).productVariant(variant).quantity(qty).build()));
    }

    private void runConcurrently(List<Runnable> tasks) throws InterruptedException {
        ExecutorService executor = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(tasks.size());
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(tasks.size());
        for (Runnable task : tasks) {
            executor.submit(() -> {
                ready.countDown();
                try {
                    start.await(5, TimeUnit.SECONDS);
                    task.run();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    done.countDown();
                }
            });
        }
        assertTrue(ready.await(5, TimeUnit.SECONDS));
        start.countDown();
        assertTrue(done.await(20, TimeUnit.SECONDS));
        executor.shutdown();
    }

    private Map<String, String> buildSignedVNPayParams(Payment payment, String amountStr, String rspCode) {
        Map<String, String> params = new TreeMap<>();
        params.put("vnp_TmnCode", vnPayProperties.getTmnCode());
        params.put("vnp_Amount", amountStr);
        params.put("vnp_BankCode", "NCB");
        params.put("vnp_OrderInfo", "Pay order");
        params.put("vnp_PayDate", "20261220210000");
        params.put("vnp_ResponseCode", rspCode);
        params.put("vnp_TransactionStatus", rspCode);
        params.put("vnp_TransactionNo", String.valueOf(System.nanoTime()));
        params.put("vnp_TxnRef", payment.getId().toString());
        String hash = VNPayUtils.hashAllFields(params, vnPayProperties.getHashSecret());
        params.put("vnp_SecureHash", hash);
        return params;
    }

    // ==================== 1-8: CONCURRENCY, DEADLOCK & IDEMPOTENCY ====================

    @Test
    void concurrentCheckoutOnLastStockHasOneWinner() throws InterruptedException {
        TestWorld w = createTestWorld(1, 10, BigDecimal.ZERO);
        CartItem ci1 = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        CartItem ci2 = addCartItem(w.cart2(), w.product1(), w.variant1(), 1);

        AtomicInteger successes = new AtomicInteger();
        AtomicInteger stockFailures = new AtomicInteger();

        runConcurrently(List.of(
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                                w.addr1().getId(), PaymentMethod.COD, List.of(ci1.getId()),
                                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        if (ex.getErrorCode() == ErrorCode.INSUFFICIENT_STOCK) stockFailures.incrementAndGet();
                    }
                },
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer2().getId(), new PlaceOrderRequest(
                                w.addr2().getId(), PaymentMethod.COD, List.of(ci2.getId()),
                                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        if (ex.getErrorCode() == ErrorCode.INSUFFICIENT_STOCK) stockFailures.incrementAndGet();
                    }
                }
        ));

        assertEquals(1, successes.get());
        assertEquals(1, stockFailures.get());
        ProductVariant updated = productVariantRepository.findById(w.variant1().getId()).orElseThrow();
        assertEquals(0, updated.getStockQuantity());
    }

    @Test
    void concurrentMultiItemCheckoutReverseOrderNoDeadlock() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem b1ItemA = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        CartItem b1ItemB = addCartItem(w.cart1(), w.product2(), w.variant2(), 1);

        CartItem b2ItemB = addCartItem(w.cart2(), w.product2(), w.variant2(), 1);
        CartItem b2ItemA = addCartItem(w.cart2(), w.product1(), w.variant1(), 1);

        AtomicInteger successes = new AtomicInteger();
        List<Throwable> errors = Collections.synchronizedList(new ArrayList<>());

        runConcurrently(List.of(
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                                w.addr1().getId(), PaymentMethod.COD,
                                List.of(b1ItemA.getId(), b1ItemB.getId()),
                                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()),
                                        new ShopOrderRequest(w.shop2().getId(), List.of()))));
                        successes.incrementAndGet();
                    } catch (Throwable t) {
                        errors.add(t);
                    }
                },
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer2().getId(), new PlaceOrderRequest(
                                w.addr2().getId(), PaymentMethod.COD,
                                List.of(b2ItemB.getId(), b2ItemA.getId()),
                                List.of(new ShopOrderRequest(w.shop2().getId(), List.of()),
                                        new ShopOrderRequest(w.shop1().getId(), List.of()))));
                        successes.incrementAndGet();
                    } catch (Throwable t) {
                        errors.add(t);
                    }
                }
        ));

        assertTrue(errors.isEmpty(), "Expected no deadlocks or errors, got: " + errors);
        assertEquals(2, successes.get());
        assertEquals(8, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());
        assertEquals(8, productVariantRepository.findById(w.variant2().getId()).orElseThrow().getStockQuantity());
    }

    @Test
    void concurrentCheckoutOnLastVoucherHasOneWinner() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        Voucher voucher = transactionTemplate.execute(s -> voucherRepository.saveAndFlush(Voucher.builder()
                .code("LAST1-" + UUID.randomUUID().toString().substring(0, 6))
                .name("Last Slot Voucher")
                .type(VoucherType.SHOP).shop(w.shop1())
                .appliesTo(VoucherAppliesTo.PRODUCT)
                .discountType(DiscountType.FIXED_AMOUNT)
                .discountValue(BigDecimal.valueOf(50000))
                .minOrderAmount(BigDecimal.valueOf(100000))
                .usageLimit(1).usedCount(0).reservedCount(0).usageLimitPerUser(1)
                .startDate(LocalDateTime.now().minusDays(1))
                .endDate(LocalDateTime.now().plusDays(1))
                .build()));

        CartItem ci1 = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        CartItem ci2 = addCartItem(w.cart2(), w.product1(), w.variant1(), 1);

        AtomicInteger successes = new AtomicInteger();
        AtomicInteger failures = new AtomicInteger();

        runConcurrently(List.of(
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                                w.addr1().getId(), PaymentMethod.COD, List.of(ci1.getId()),
                                List.of(new ShopOrderRequest(w.shop1().getId(), List.of(voucher.getId())))));
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        failures.incrementAndGet();
                    }
                },
                () -> {
                    try {
                        checkoutService.placeOrder(w.buyer2().getId(), new PlaceOrderRequest(
                                w.addr2().getId(), PaymentMethod.COD, List.of(ci2.getId()),
                                List.of(new ShopOrderRequest(w.shop1().getId(), List.of(voucher.getId())))));
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        failures.incrementAndGet();
                    }
                }
        ));

        assertEquals(1, successes.get());
        assertEquals(1, failures.get());
        Voucher reloaded = voucherRepository.findById(voucher.getId()).orElseThrow();
        assertTrue(reloaded.getUsedCount() <= 1);
    }

    @Test
    void concurrentDuplicateOrderSubmissionCreatesOneOrder() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        String idemKey = "idem-" + UUID.randomUUID();
        PlaceOrderRequest req = new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.COD, null, null,
                List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of())),
                null, null, idemKey);

        List<UUID> paymentIds = Collections.synchronizedList(new ArrayList<>());
        AtomicInteger errors = new AtomicInteger();

        runConcurrently(List.of(
                () -> {
                    try {
                        paymentIds.add(checkoutService.placeOrder(w.buyer1().getId(), req).paymentId());
                    } catch (Exception e) {
                        errors.incrementAndGet();
                    }
                },
                () -> {
                    try {
                        paymentIds.add(checkoutService.placeOrder(w.buyer1().getId(), req).paymentId());
                    } catch (Exception e) {
                        errors.incrementAndGet();
                    }
                }
        ));

        List<Order> orders = orderRepository.findByUserId(w.buyer1().getId());
        assertEquals(1, orders.size());
        assertEquals(9, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());
        assertTrue(paymentIds.size() >= 1);
        assertEquals(1, new HashSet<>(paymentIds).size());
    }

    @Test
    void reusingAnotherBuyersCheckoutKeyIsRejected() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci1 = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        CartItem ci2 = addCartItem(w.cart2(), w.product1(), w.variant1(), 1);
        String sharedKey = "idem-" + UUID.randomUUID();

        checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.COD, null, null,
                List.of(ci1.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of())),
                null, null, sharedKey));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                checkoutService.placeOrder(w.buyer2().getId(), new PlaceOrderRequest(
                        w.addr2().getId(), PaymentMethod.COD, null, null,
                        List.of(ci2.getId()),
                        List.of(new ShopOrderRequest(w.shop1().getId(), List.of())),
                        null, null, sharedKey)));
        assertEquals(ErrorCode.ACCESS_DENIED, ex.getErrorCode());
    }

    @Test
    void concurrentPaymentIpnAndCallbackConfirmOrderOnce() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        String vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).toBigInteger().toString();
        Map<String, String> params = buildSignedVNPayParams(payment, vnpAmount, "00");

        List<Throwable> errors = Collections.synchronizedList(new ArrayList<>());
        runConcurrently(List.of(
                () -> {
                    try { vnPayService.processIpn(new TreeMap<>(params)); } catch (Throwable t) { errors.add(t); }
                },
                () -> {
                    try { vnPayService.processCallback(new TreeMap<>(params)); } catch (Throwable t) { errors.add(t); }
                }
        ));

        assertTrue(errors.isEmpty(), "Unexpected errors: " + errors);
        Payment updatedPayment = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals(PaymentStatus.PAID, updatedPayment.getStatus());
        Order updatedOrder = orderRepository.findByPaymentId(payment.getId()).get(0);
        assertEquals(OrderStatus.PENDING_CONFIRMATION, updatedOrder.getStatus());
    }

    @Test
    void concurrentReturnRequestAndAutoCompleteHaveOneWinner() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.COD, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));
        UUID orderId = placed.orders().get(0).orderId();

        transactionTemplate.executeWithoutResult(s -> {
            Order o = orderRepository.findById(orderId).orElseThrow();
            o.setStatus(OrderStatus.DELIVERED);
            o.setDeliveredAt(LocalDateTime.now().minusHours(2));
            orderRepository.saveAndFlush(o);
        });

        runConcurrently(List.of(
                () -> {
                    try {
                        returnRequestService.createReturnRequest(w.buyer1().getId(), orderId,
                                new CreateReturnRequest("Defective item", null, "VCB", "123456", "BUYER"));
                    } catch (Exception ignored) {}
                },
                () -> {
                    try {
                        escrowTasks.autoCompleteSingleOrder(orderId);
                    } catch (Exception ignored) {}
                }
        ));

        Order finalOrder = orderRepository.findById(orderId).orElseThrow();
        Seller finalSeller = sellerRepository.findById(w.seller1().getId()).orElseThrow();
        assertTrue(finalOrder.getStatus() == OrderStatus.RETURN_REQUESTED || finalOrder.getStatus() == OrderStatus.COMPLETED);
        if (finalOrder.getStatus() == OrderStatus.RETURN_REQUESTED) {
            assertEquals(0, finalSeller.getBalance().compareTo(BigDecimal.ZERO));
        } else {
            assertTrue(finalSeller.getBalance().compareTo(BigDecimal.ZERO) > 0);
        }
    }

    @Test
    void concurrentSellerWithdrawalsCannotOverdrawBalance() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.valueOf(60_000_000));
        WithdrawalRequest req = new WithdrawalRequest(BigDecimal.valueOf(40_000_000));

        AtomicInteger successes = new AtomicInteger();
        AtomicInteger failures = new AtomicInteger();

        runConcurrently(List.of(
                () -> {
                    try {
                        sellerWalletService.requestWithdrawal(w.sellerUser1().getId(), req);
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        failures.incrementAndGet();
                    }
                },
                () -> {
                    try {
                        sellerWalletService.requestWithdrawal(w.sellerUser1().getId(), req);
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        failures.incrementAndGet();
                    }
                }
        ));

        assertEquals(1, successes.get());
        assertEquals(1, failures.get());
        Seller reloaded = sellerRepository.findById(w.seller1().getId()).orElseThrow();
        assertEquals(0, reloaded.getBalance().compareTo(BigDecimal.valueOf(20_000_000)));
    }

    // ==================== 9-12: SELLER IDOR & ANTI-SELF-BUYING ====================

    @Test
    void sellerCannotViewOrUpdateAnotherSellersOrder() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        UUID shop1OrderId = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.COD, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of())))).orders().get(0).orderId();

        assertThrows(BusinessException.class, () ->
                sellerOrderService.getSellerOrderDetail(w.sellerUser2().getId(), shop1OrderId));
        assertThrows(BusinessException.class, () ->
                sellerOrderService.updateSellerOrderStatus(w.sellerUser2().getId(), shop1OrderId,
                        new UpdateSellerOrderStatusRequest(OrderStatus.CONFIRMED, "hijack")));

        Order intact = orderRepository.findById(shop1OrderId).orElseThrow();
        assertEquals(OrderStatus.PENDING_CONFIRMATION, intact.getStatus());
    }

    @Test
    void sellerCannotModifyAnotherSellersProduct() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        UpdateProductRequest editReq = new UpdateProductRequest(
                w.category().getId(), "Hacked Product Name", "HackBrand", "desc",
                Map.of("color", "black"), List.of(new CreateProductImageRequest("https://cdn.test/a.jpg", 0)));

        assertThrows(BusinessException.class, () ->
                sellerProductService.updateProduct(w.sellerUser2().getId(), w.product1().getId(), editReq));
        assertThrows(BusinessException.class, () ->
                sellerProductService.deleteProduct(w.sellerUser2().getId(), w.product1().getId()));

        Product intact = productRepository.findById(w.product1().getId()).orElseThrow();
        assertFalse(intact.isDeleted());
        assertTrue(intact.getName().startsWith("IT Laptop"));
    }

    @Test
    void sellerCannotProcessAnotherSellersReturnRequest() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        UUID orderId = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.COD, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of())))).orders().get(0).orderId();

        transactionTemplate.executeWithoutResult(s -> {
            Order o = orderRepository.findById(orderId).orElseThrow();
            o.setStatus(OrderStatus.DELIVERED);
            o.setDeliveredAt(LocalDateTime.now().minusHours(1));
            orderRepository.saveAndFlush(o);
        });

        UUID returnReqId = returnRequestService.createReturnRequest(w.buyer1().getId(), orderId,
                new CreateReturnRequest("Damaged box", null, "VCB", "112233", "BUYER")).id();

        assertThrows(BusinessException.class, () ->
                returnRequestService.processReturnRequest(w.sellerUser2().getId(), returnReqId,
                        new ProcessReturnRequest(ReturnRequestStatus.REJECTED, "Not yours")));

        ReturnRequest intact = returnRequestRepository.findById(returnReqId).orElseThrow();
        assertEquals(ReturnRequestStatus.PENDING, intact.getStatus());
    }

    @Test
    void sellerCannotPurchaseOwnShopProduct() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        Cart sellerCart = transactionTemplate.execute(s ->
                cartRepository.saveAndFlush(Cart.builder().user(w.sellerUser1()).build()));
        Address sellerAddr = transactionTemplate.execute(s -> createAddress(w.sellerUser1()));
        CartItem ownItem = addCartItem(sellerCart, w.product1(), w.variant1(), 1);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                checkoutService.placeOrder(w.sellerUser1().getId(), new PlaceOrderRequest(
                        sellerAddr.getId(), PaymentMethod.COD, List.of(ownItem.getId()),
                        List.of(new ShopOrderRequest(w.shop1().getId(), List.of())))));
        assertEquals(ErrorCode.CANNOT_ADD_OWN_PRODUCT, ex.getErrorCode());
    }

    // ==================== 13-15: REFUND ====================

    @Test
    void concurrentDuplicateRefundRequestsRefundOnce() throws InterruptedException {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        String vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).toBigInteger().toString();
        vnPayService.processIpn(buildSignedVNPayParams(payment, vnpAmount, "00"));

        UUID orderId = placed.orders().get(0).orderId();
        transactionTemplate.executeWithoutResult(s -> {
            Order o = orderRepository.findById(orderId).orElseThrow();
            o.setStatus(OrderStatus.DELIVERED);
            o.setDeliveredAt(LocalDateTime.now().minusHours(1));
            orderRepository.saveAndFlush(o);
        });

        UUID returnReqId = returnRequestService.createReturnRequest(w.buyer1().getId(), orderId,
                new CreateReturnRequest("Wrong specs", null, "VCB", "998877", "BUYER")).id();

        AtomicInteger successes = new AtomicInteger();
        AtomicInteger rejections = new AtomicInteger();
        ProcessReturnRequest approve = new ProcessReturnRequest(ReturnRequestStatus.APPROVED, "Approved");

        runConcurrently(List.of(
                () -> {
                    try {
                        returnRequestService.processReturnRequest(w.sellerUser1().getId(), returnReqId, approve);
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        rejections.incrementAndGet();
                    }
                },
                () -> {
                    try {
                        returnRequestService.processReturnRequest(w.sellerUser1().getId(), returnReqId, approve);
                        successes.incrementAndGet();
                    } catch (BusinessException ex) {
                        rejections.incrementAndGet();
                    }
                }
        ));

        assertEquals(1, successes.get());
        assertEquals(1, rejections.get());
        List<RefundTransaction> refunds = refundTransactionRepository.findByOrderId(orderId);
        assertEquals(1, refunds.size());
    }

    @Test
    void refundExceedingPaidAmountIsRejected() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        String vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).toBigInteger().toString();
        vnPayService.processIpn(buildSignedVNPayParams(payment, vnpAmount, "00"));

        BigDecimal overAmount = payment.getAmount().add(BigDecimal.valueOf(100_000));
        assertThrows(BusinessException.class, () ->
                vnPayService.refundTransaction(payment.getId(), overAmount, "03", "Over refund", "admin", "127.0.0.1"));
    }

    @Test
    void unpaidOrderCannotBeRefunded() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        assertThrows(BusinessException.class, () ->
                vnPayService.refundTransaction(placed.paymentId(), BigDecimal.valueOf(100_000),
                        "02", "Unpaid refund", "admin", "127.0.0.1"));
        Payment stillPending = paymentRepository.findById(placed.paymentId()).orElseThrow();
        assertEquals(PaymentStatus.PENDING, stillPending.getStatus());
    }

    // ==================== 16-17: BUYER CANCEL UNPAID & PAID ====================

    @Test
    void buyerCancelsUnpaidOrderClusterRestoresStockAndReleasesVouchers() {
        TestWorld w = createTestWorld(5, 5, BigDecimal.ZERO);
        Voucher voucher = transactionTemplate.execute(s -> voucherRepository.saveAndFlush(Voucher.builder()
                .code("REL-" + UUID.randomUUID().toString().substring(0, 6))
                .name("Release Voucher")
                .type(VoucherType.SHOP).shop(w.shop1())
                .appliesTo(VoucherAppliesTo.PRODUCT)
                .discountType(DiscountType.FIXED_AMOUNT)
                .discountValue(BigDecimal.valueOf(50000))
                .minOrderAmount(BigDecimal.valueOf(100000))
                .usageLimit(5).usedCount(0).reservedCount(0).usageLimitPerUser(1)
                .startDate(LocalDateTime.now().minusDays(1))
                .endDate(LocalDateTime.now().plusDays(1))
                .build()));

        CartItem ci1 = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        CartItem ci2 = addCartItem(w.cart1(), w.product2(), w.variant2(), 1);

        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci1.getId(), ci2.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of(voucher.getId())),
                        new ShopOrderRequest(w.shop2().getId(), List.of()))));

        UUID firstOrderId = placed.orders().get(0).orderId();
        orderService.cancelBuyerOrder(w.buyer1().getId(), firstOrderId,
                new CancelOrderRequest(CancellationReasonCode.BUYER_CHANGED_MIND, "Cancel unpaid cluster"));

        List<Order> clusterOrders = orderRepository.findByPaymentId(placed.paymentId());
        assertEquals(2, clusterOrders.size());
        assertTrue(clusterOrders.stream().allMatch(o -> o.getStatus() == OrderStatus.CANCELLED));
        assertEquals(5, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());
        assertEquals(5, productVariantRepository.findById(w.variant2().getId()).orElseThrow().getStockQuantity());
        assertEquals(0, voucherRepository.findById(voucher.getId()).orElseThrow().getReservedCount());
    }

    @Test
    void buyerCancelsPaidOrderBeforeShippingTriggersRefundAndRestoresStock() {
        TestWorld w = createTestWorld(5, 5, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 2);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        String vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).toBigInteger().toString();
        vnPayService.processIpn(buildSignedVNPayParams(payment, vnpAmount, "00"));

        UUID orderId = placed.orders().get(0).orderId();
        orderService.cancelBuyerOrder(w.buyer1().getId(), orderId,
                new CancelOrderRequest(CancellationReasonCode.BUYER_CHANGED_MIND, "Cancel paid order"));

        Order cancelled = orderRepository.findById(orderId).orElseThrow();
        assertEquals(OrderStatus.CANCELLED, cancelled.getStatus());
        assertEquals(5, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());
        List<RefundTransaction> refunds = refundTransactionRepository.findByOrderId(orderId);
        assertEquals(1, refunds.size());
    }

    // ==================== 18-21: PAYMENT ====================

    @Test
    void tamperedPaymentSignatureIsRejectedWithoutUpdatingOrder() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        String vnpAmount = payment.getAmount().multiply(BigDecimal.valueOf(100)).toBigInteger().toString();
        Map<String, String> params = buildSignedVNPayParams(payment, vnpAmount, "00");
        params.put("vnp_SecureHash", "0000000000000000000000000000000000000000000000000000000000000000");

        var ipnResp = vnPayService.processIpn(params);
        assertEquals("97", ipnResp.rspCode());
        assertEquals(PaymentStatus.PENDING, paymentRepository.findById(payment.getId()).orElseThrow().getStatus());
        assertEquals(OrderStatus.PENDING_PAYMENT, orderRepository.findByPaymentId(payment.getId()).get(0).getStatus());
    }

    @Test
    void paymentAmountMismatchIsRejected() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 1);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        Payment payment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        Map<String, String> params = buildSignedVNPayParams(payment, "10000", "00");

        var ipnResp = vnPayService.processIpn(params);
        assertEquals("04", ipnResp.rspCode());
        assertEquals(PaymentStatus.PENDING, paymentRepository.findById(payment.getId()).orElseThrow().getStatus());
        assertEquals(OrderStatus.PENDING_PAYMENT, orderRepository.findByPaymentId(payment.getId()).get(0).getStatus());
    }

    @Test
    void expiredUnpaidOrdersAreAutoCancelledAndStockRestored() {
        TestWorld w = createTestWorld(5, 5, BigDecimal.ZERO);
        CartItem ci = addCartItem(w.cart1(), w.product1(), w.variant1(), 2);
        PlaceOrderResponse placed = checkoutService.placeOrder(w.buyer1().getId(), new PlaceOrderRequest(
                w.addr1().getId(), PaymentMethod.VNPAY, List.of(ci.getId()),
                List.of(new ShopOrderRequest(w.shop1().getId(), List.of()))));

        assertEquals(3, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());

        transactionTemplate.executeWithoutResult(s ->
                entityManager.createNativeQuery("UPDATE payments SET created_at = :oldTime WHERE id = :pid")
                        .setParameter("oldTime", LocalDateTime.now().minusMinutes(20))
                        .setParameter("pid", placed.paymentId())
                        .executeUpdate());

        escrowTasks.cancelExpiredVNPayPayment(placed.paymentId());

        Payment expiredPayment = paymentRepository.findById(placed.paymentId()).orElseThrow();
        assertEquals(PaymentStatus.CANCELLED, expiredPayment.getStatus());
        Order cancelledOrder = orderRepository.findByPaymentId(placed.paymentId()).get(0);
        assertEquals(OrderStatus.CANCELLED, cancelledOrder.getStatus());
        assertEquals(5, productVariantRepository.findById(w.variant1().getId()).orElseThrow().getStockQuantity());
    }

    @Test
    void linkingSixthSavedCardIsRejectedAtFiveCardLimit() {
        TestWorld w = createTestWorld(10, 10, BigDecimal.ZERO);
        transactionTemplate.executeWithoutResult(s -> {
            for (int i = 1; i <= 5; i++) {
                userPaymentInfoRepository.saveAndFlush(UserPaymentInfo.builder()
                        .user(w.buyer1())
                        .vnpToken("tok-" + UUID.randomUUID())
                        .cardMask("970400******000" + i)
                        .bankCode("NCB")
                        .cardType("ATM")
                        .isDefault(i == 1)
                        .status(PaymentInfoStatus.ACTIVE)
                        .build());
            }
        });

        BusinessException ex = assertThrows(BusinessException.class, () ->
                userPaymentInfoService.initiateTokenLink(w.buyer1().getId(), "127.0.0.1"));
        assertEquals(ErrorCode.PAYMENT_INFO_LIMIT_EXCEEDED, ex.getErrorCode());
    }
}
