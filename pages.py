"""Search landing pages (one per business type, feature and the ZATCA guide), English + Arabic.
Run after build.py:  python build.py && python pages.py
Writes <slug>/index.html and ar/<slug>/index.html, adds the links to both home footers,
and refreshes the page list in sitemap.xml and llms.txt. Only claims that the home page already makes."""
import html, json, re
from PIL import Image
from pathlib import Path

SITE = "https://ceevora.com/"
AR_W = (960, 1600, 2400)
E = lambda s: html.escape(s, quote=True)

# key, slug, screenshot, group  ->  per-language: title, desc, h1, lead, points [(h3, p)], faq [(q, a)]
PAGES = [
 ("cafe", "cafe-pos", "terminal", "type", {
  "en": dict(nav="Cafés", title="Café POS System in Saudi Arabia | Ceevora POS",
   desc="Café point of sale for Saudi Arabia: fast counter checkout, combos and offers, recipes that deduct ingredients, offline sales and VAT reports. Arabic and English.",
   h1="POS system for cafés in Saudi Arabia",
   lead="Serve the morning queue fast, keep every branch on the same menu and prices, and see what sold by the hour. Ceevora POS runs on Windows and Android tills in Arabic and English.",
   points=[("Fast counter checkout", "Menu buttons and barcode scanning, held orders, discounts and split payments. Accept cash and supported mada, Visa, Mastercard and digital wallet payments."),
           ("Combos, offers and shop menus", "Build combos and promotions, and give each branch its own menu and prices from one console."),
           ("Recipes that use up stock", "When Inventory is enabled and a drink has a recipe, every sale deducts its milk, beans and cups in the units you set."),
           ("Keeps selling offline", "If the internet drops, supported counter sales are saved on the till and sync to the cloud when the connection returns."),
           ("Sales by hour and cashier", "Compare sales by shop, hour, terminal, cashier, product and category, then export daily sales and VAT reports.")],
   faq=[("Can each café branch have its own menu?", "Yes. Configure menus by shop, track stock by location and compare branches in the management console."),
        ("Which payment methods can a café accept?", "Cash and supported mada, Visa, Mastercard and digital wallet payments, depending on your payment terminal and provider.")]),
  "ar": dict(nav="المقاهي", title="نظام كاشير للمقاهي في السعودية | سيڤورا POS",
   desc="نظام نقاط بيع للمقاهي في السعودية: دفع سريع على الكاونتر، كومبو وعروض، وصفات تخصم المكونات، بيع دون اتصال وتقارير ضريبة القيمة المضافة. بالعربية والإنجليزية.",
   h1="نظام كاشير للمقاهي في السعودية",
   lead="اخدم طابور الصباح بسرعة، ووحّد القائمة والأسعار في كل الفروع، واعرف ما بِيع في كل ساعة. يعمل سيڤورا POS على أجهزة ويندوز وأندرويد بالعربية والإنجليزية.",
   points=[("دفع سريع على الكاونتر", "أزرار القائمة وقراءة الباركود، تعليق الطلبات، الخصومات وتقسيم الدفع. اقبل النقد ومدى وفيزا وماستركارد والمحافظ الرقمية المدعومة."),
           ("كومبو وعروض وقوائم لكل فرع", "أنشئ الكومبو والعروض، وامنح كل فرع قائمته وأسعاره من لوحة واحدة."),
           ("وصفات تخصم المخزون", "عند تفعيل المخزون ووجود وصفة للمشروب، يخصم كل بيع الحليب والبن والأكواب بالوحدات التي تحددها."),
           ("يستمر البيع دون اتصال", "إذا انقطع الإنترنت تُحفظ مبيعات الكاونتر المدعومة على الجهاز وتُزامَن مع السحابة عند عودة الاتصال."),
           ("المبيعات حسب الساعة والكاشير", "قارن المبيعات حسب الفرع والساعة والجهاز والكاشير والمنتج والفئة، وصدّر تقارير المبيعات اليومية وضريبة القيمة المضافة.")],
   faq=[("هل يمكن لكل فرع من المقهى أن تكون له قائمته الخاصة؟", "نعم. اضبط القوائم لكل فرع، وتتبع المخزون حسب الموقع، وقارن الفروع في لوحة الإدارة."),
        ("ما طرق الدفع التي يقبلها المقهى؟", "النقد ومدى وفيزا وماستركارد والمحافظ الرقمية المدعومة، بحسب جهاز الدفع ومزوّد الخدمة.")])}),
 ("restaurant", "restaurant-pos", "transaction_history", "type", {
  "en": dict(nav="Restaurants", title="Restaurant POS System in Saudi Arabia | Ceevora POS",
   desc="Restaurant point of sale for Saudi Arabia: held orders, split payments, delivery-provider orders, manager approval for refunds, inventory and VAT reports.",
   h1="Restaurant POS system for Saudi Arabia",
   lead="Hold orders, split the bill, take delivery-app orders from enabled providers and keep refunds under a manager's eye. One system from the till to the general ledger.",
   points=[("Held orders and split payments", "Park an order, come back to it, split payment across methods and process returns."),
           ("Delivery orders in one inbox", "Receive orders from enabled delivery providers after provider activation, store setup and product mapping."),
           ("Approvals for refunds and voids", "Cashiers look up a sale and request manager approval, so every reversal has a name on it."),
           ("Stock, recipes and the central kitchen", "Deduct recipe ingredients at checkout, receive finished goods from a central kitchen and track waste."),
           ("Daily journal vouchers", "Payment methods and business events map to your chart of accounts, with store-level daily vouchers that drill down to receipts.")],
   faq=[("Can I receive delivery app orders?", "The delivery inbox supports enabled providers. Provider activation, store configuration and POS product mapping are required."),
        ("How are refunds and voids approved?", "Cashiers can look up a sale and request manager approval. These reversals require an online connection.")]),
  "ar": dict(nav="المطاعم", title="نظام كاشير للمطاعم في السعودية | سيڤورا POS",
   desc="نظام نقاط بيع للمطاعم في السعودية: تعليق الطلبات، تقسيم الدفع، طلبات تطبيقات التوصيل، موافقة المدير على الاسترجاع، المخزون وتقارير ضريبة القيمة المضافة.",
   h1="نظام كاشير للمطاعم في السعودية",
   lead="علّق الطلبات، وقسّم الفاتورة، واستقبل طلبات تطبيقات التوصيل المفعّلة، وأبقِ الاسترجاع تحت إشراف المدير. نظام واحد من الكاشير إلى دفتر الأستاذ العام.",
   points=[("تعليق الطلبات وتقسيم الدفع", "علّق الطلب وعد إليه لاحقًا، وقسّم الدفع بين أكثر من طريقة، وعالج المرتجعات."),
           ("طلبات التوصيل في صندوق واحد", "استقبل طلبات مزوّدي التوصيل المفعّلين بعد تفعيل المزوّد وإعداد الفرع وربط المنتجات."),
           ("موافقات الاسترجاع والإلغاء", "يبحث الكاشير عن البيع ويطلب موافقة المدير، فيكون لكل عملية عكسية مسؤول واضح."),
           ("المخزون والوصفات والمطبخ المركزي", "اخصم مكونات الوصفات عند البيع، واستلم المنتجات الجاهزة من المطبخ المركزي، وتتبع الهدر."),
           ("قيود يومية", "تُربط طرق الدفع وأحداث العمل بدليل الحسابات، مع قيود يومية لكل فرع تصل حتى الإيصال.")],
   faq=[("هل يمكنني استقبال طلبات تطبيقات التوصيل؟", "يدعم صندوق التوصيل المزوّدين المفعّلين، ويتطلب ذلك تفعيل المزوّد وإعداد الفرع وربط منتجات نقطة البيع."),
        ("كيف تتم الموافقة على الاسترجاع والإلغاء؟", "يبحث الكاشير عن البيع ويطلب موافقة المدير، وتتطلب هذه العمليات اتصالًا بالإنترنت.")])}),
 ("bakery", "bakery-pos", "stock", "type", {
  "en": dict(nav="Bakeries and donut shops", title="Bakery & Donut Shop POS in Saudi Arabia | Ceevora POS",
   desc="POS for bakeries and donut shops in Saudi Arabia: central kitchen transfers, daily waste and leftovers, batch and expiry tracking, stock counts and VAT reports.",
   h1="POS for bakeries and donut shops",
   lead="Bake in a central kitchen, send trays to every shop and know what was sold, wasted or left over at close. Ceevora POS links the till to stock, transfers and accounting.",
   points=[("Central kitchen to every shop", "Receive finished goods from a central kitchen and transfer stock between shops."),
           ("Waste, damage and leftovers", "Record what was thrown away, damaged or left at the end of each day, per shop."),
           ("Batch and expiry tracking", "Track batches and expiry dates, run physical counts and review variances."),
           ("Orders for business customers", "Customer-specific prices, credit terms, standing orders and production lists by kitchen for dealers, schools and cafés."),
           ("Fast counter checkout", "Barcode scanning and menu buttons, discounts, returns and split payments in Arabic or English.")],
   faq=[("Can I track expiry dates and stock counts?", "Yes. Inventory includes batch and expiry tracking, physical counts and variance review."),
        ("Can I handle orders for business customers?", "The back-office workflow supports customer prices, credit terms, standing orders and production lists by kitchen.")]),
  "ar": dict(nav="المخابز ومحلات الدونات", title="نظام كاشير للمخابز ومحلات الدونات | سيڤورا POS",
   desc="نظام نقاط بيع للمخابز ومحلات الدونات في السعودية: تحويلات المطبخ المركزي، الهدر والمتبقي يوميًا، تتبع الدفعات وتواريخ الانتهاء، الجرد وتقارير الضريبة.",
   h1="نظام كاشير للمخابز ومحلات الدونات",
   lead="اخبز في مطبخ مركزي، وأرسل الصواني إلى كل فرع، واعرف ما بِيع وما هُدر وما تبقى عند الإغلاق. يربط سيڤورا POS الكاشير بالمخزون والتحويلات والمحاسبة.",
   points=[("من المطبخ المركزي إلى كل فرع", "استلم المنتجات الجاهزة من المطبخ المركزي وحوّل المخزون بين الفروع."),
           ("الهدر والتالف والمتبقي", "سجّل ما تم التخلص منه أو تلف أو تبقى في نهاية كل يوم لكل فرع."),
           ("تتبع الدفعات وتواريخ الانتهاء", "تتبع الدفعات وتواريخ الانتهاء، ونفّذ الجرد الفعلي وراجع الفروقات."),
           ("طلبات عملاء الأعمال", "أسعار خاصة بكل عميل، وشروط آجلة، وطلبات ثابتة، وقوائم إنتاج لكل مطبخ للموزعين والمدارس والمقاهي."),
           ("دفع سريع على الكاونتر", "قراءة الباركود وأزرار القائمة، الخصومات والمرتجعات وتقسيم الدفع بالعربية أو الإنجليزية.")],
   faq=[("هل يمكنني تتبع تواريخ الانتهاء والجرد؟", "نعم. يشمل المخزون تتبع الدفعات وتواريخ الانتهاء والجرد الفعلي ومراجعة الفروقات."),
        ("هل يمكنني إدارة طلبات عملاء الأعمال؟", "يدعم النظام أسعار العملاء والشروط الآجلة والطلبات الثابتة وقوائم الإنتاج لكل مطبخ.")])}),
 ("retail", "retail-pos", "products", "type", {
  "en": dict(nav="Specialty retail", title="Retail POS System for Saudi Shops | Ceevora POS",
   desc="Retail point of sale for specialty shops in Saudi Arabia: product photos, barcodes and units, stock counts and transfers, customer prices and VAT reports.",
   h1="Retail POS for specialty shops in Saudi Arabia",
   lead="Scan, sell and know exactly what is on the shelf in every shop. Ceevora POS keeps products, prices, stock and customer terms in one system.",
   points=[("Products, barcodes and units", "Product photos, categories, units of measure, barcodes and prices, with bilingual catalogue names."),
           ("Stock counts and transfers", "Count stock, review variances and adjustments, and move stock between shops."),
           ("Customer prices and credit", "Set customer-specific prices and credit terms for business buyers."),
           ("Promotions", "Build offers and combos and see how each promotion sold in the reports."),
           ("Role-based access", "Give staff access to their assigned shops only, with supervisor approval for actions such as stock adjustments.")],
   faq=[("Does Ceevora POS support Arabic?", "Yes. Ceevora POS supports Arabic and English interfaces, including right-to-left and bilingual catalogue names."),
        ("What hardware can we use?", "Windows or Android POS devices. Share your payment terminal, printer, cash drawer, scanner or scale models to confirm compatibility.")]),
  "ar": dict(nav="محلات التجزئة المتخصصة", title="نظام كاشير لمحلات التجزئة في السعودية | سيڤورا POS",
   desc="نظام نقاط بيع لمحلات التجزئة المتخصصة في السعودية: صور المنتجات والباركود والوحدات، الجرد والتحويلات، أسعار العملاء وتقارير ضريبة القيمة المضافة.",
   h1="نظام كاشير لمحلات التجزئة المتخصصة في السعودية",
   lead="امسح وبِع واعرف بدقة ما على الرف في كل فرع. يجمع سيڤورا POS المنتجات والأسعار والمخزون وشروط العملاء في نظام واحد.",
   points=[("المنتجات والباركود والوحدات", "صور المنتجات والفئات ووحدات القياس والباركود والأسعار، مع أسماء ثنائية اللغة."),
           ("الجرد والتحويلات", "اجرد المخزون، وراجع الفروقات والتسويات، وحوّل البضاعة بين الفروع."),
           ("أسعار العملاء والآجل", "حدد أسعارًا خاصة وشروطًا آجلة لعملاء الأعمال."),
           ("العروض", "أنشئ العروض والكومبو وتابع مبيعات كل عرض في التقارير."),
           ("صلاحيات حسب الدور", "امنح الموظفين الوصول إلى فروعهم فقط، مع موافقة المشرف على إجراءات مثل تسويات المخزون.")],
   faq=[("هل يدعم سيڤورا POS اللغة العربية؟", "نعم. يدعم واجهتين بالعربية والإنجليزية، بما في ذلك الاتجاه من اليمين إلى اليسار وأسماء المنتجات بلغتين."),
        ("ما الأجهزة التي يمكننا استخدامها؟", "أجهزة نقاط البيع بنظام ويندوز أو أندرويد. شارك طرازات جهاز الدفع والطابعة ودرج النقد والماسح والميزان لتأكيد التوافق.")])}),
 ("offline", "offline-pos", "terminal", "feature", {
  "en": dict(nav="Offline POS", title="Offline POS: Keep Selling When the Internet Drops | Ceevora POS",
   desc="Ceevora POS saves supported checkout sales on the till when the internet is down and syncs them to the cloud when it returns. Built for Saudi cafés, restaurants and shops.",
   h1="Keep selling when the internet drops",
   lead="An outage at lunchtime should not close your till. Ceevora POS records supported counter sales on the device and syncs them to the cloud when the connection comes back.",
   points=[("Record the sale on the POS device", "Supported checkout transactions are saved locally while the connection is down."),
           ("Sync when you are back online", "Saved sales go to the cloud database automatically once connectivity returns."),
           ("Know what needs a connection", "Online refunds, reports and provider integrations need connectivity. Electronic payments during an outage depend on your payment provider and terminal.")],
   faq=[("Does checkout work offline?", "A configured till can record core counter sales locally and sync them when the connection returns. Online refunds, reports and provider integrations require connectivity.")]),
  "ar": dict(nav="البيع دون اتصال", title="كاشير يعمل دون إنترنت: استمر في البيع | سيڤورا POS",
   desc="يحفظ سيڤورا POS مبيعات الكاشير المدعومة على الجهاز عند انقطاع الإنترنت ويزامنها مع السحابة عند عودته. مصمم للمقاهي والمطاعم والمحلات في السعودية.",
   h1="استمر في البيع عند انقطاع الإنترنت",
   lead="انقطاع الاتصال وقت الذروة لا يجب أن يوقف الكاشير. يسجل سيڤورا POS مبيعات الكاونتر المدعومة على الجهاز ويزامنها مع السحابة عند عودة الاتصال.",
   points=[("سجّل البيع على جهاز نقطة البيع", "تُحفظ عمليات الدفع المدعومة محليًا أثناء انقطاع الاتصال."),
           ("مزامنة عند عودة الاتصال", "تُرسل المبيعات المحفوظة إلى قاعدة البيانات السحابية تلقائيًا عند عودة الإنترنت."),
           ("اعرف ما يحتاج إلى اتصال", "يحتاج الاسترجاع عبر الإنترنت والتقارير وتكاملات المزوّدين إلى اتصال. ويعتمد الدفع الإلكتروني أثناء الانقطاع على مزوّد الدفع والجهاز.")],
   faq=[("هل يعمل الكاشير دون اتصال؟", "يمكن للجهاز المُعدّ تسجيل مبيعات الكاونتر الأساسية محليًا ومزامنتها عند عودة الاتصال. ويتطلب الاسترجاع عبر الإنترنت والتقارير وتكاملات المزوّدين اتصالًا.")])}),
 ("inventory", "inventory-management", "stock", "feature", {
  "en": dict(nav="Inventory management", title="Inventory Management for Cafés, Restaurants & Shops | Ceevora POS",
   desc="POS inventory for Saudi businesses: purchasing and receipts, recipe deduction, batch and expiry tracking, stock counts, variances and transfers between shops.",
   h1="Inventory that moves with every sale",
   lead="Purchasing, receipts, recipes, counts and transfers in the same system as your till, so stock levels follow what you actually sell.",
   points=[("Purchasing and receipts", "Raise purchases and receive deliveries for raw materials, packaging and finished goods."),
           ("Recipe deduction at checkout", "When a product has a recipe, each sale deducts its ingredients in the configured units."),
           ("Batches, expiry and counts", "Track batches and expiry dates, run physical counts and review variances and adjustments."),
           ("Transfers and the central kitchen", "Move stock between shops, receive from a central kitchen and record waste and damage.")],
   faq=[("Can sales use up recipe ingredients?", "Yes. When Inventory is enabled and a product has a recipe, checkout can deduct its ingredient quantities using the configured units.")]),
  "ar": dict(nav="إدارة المخزون", title="إدارة المخزون للمقاهي والمطاعم والمحلات | سيڤورا POS",
   desc="مخزون مرتبط بالكاشير للأعمال في السعودية: المشتريات والاستلام، خصم الوصفات، تتبع الدفعات وتواريخ الانتهاء، الجرد والفروقات والتحويلات بين الفروع.",
   h1="مخزون يتحرك مع كل عملية بيع",
   lead="المشتريات والاستلام والوصفات والجرد والتحويلات في النظام نفسه الذي يعمل عليه الكاشير، فتتبع مستويات المخزون ما تبيعه فعلًا.",
   points=[("المشتريات والاستلام", "أنشئ المشتريات واستلم التوريدات للمواد الخام والتغليف والمنتجات الجاهزة."),
           ("خصم الوصفات عند البيع", "عندما يكون للمنتج وصفة، يخصم كل بيع مكوناته بالوحدات المحددة."),
           ("الدفعات والانتهاء والجرد", "تتبع الدفعات وتواريخ الانتهاء، ونفّذ الجرد الفعلي وراجع الفروقات والتسويات."),
           ("التحويلات والمطبخ المركزي", "حوّل المخزون بين الفروع، واستلم من المطبخ المركزي، وسجّل الهدر والتالف.")],
   faq=[("هل يمكن للمبيعات خصم مكونات الوصفة؟", "نعم. عند تفعيل المخزون ووجود وصفة للمنتج، يخصم الكاشير كميات المكونات بالوحدات المحددة.")])}),
 ("branches", "multi-branch-pos", "stores", "feature", {
  "en": dict(nav="Multi-branch POS", title="Multi-Branch POS for Saudi Chains | Ceevora POS",
   desc="Run every branch from one console: shop-specific menus, terminals and staff roles, sales by branch and cashier, stock per location and daily journal vouchers per store.",
   h1="One console for every branch",
   lead="Add shops and tills as you grow. Each branch keeps its own menu, stock and staff access, and head office sees all of it in one place.",
   points=[("Branches and terminals", "Manage locations, register terminals and assign role-based access by location."),
           ("Menus and prices by shop", "Configure menus by shop and compare sales across locations."),
           ("Sales by branch, hour and cashier", "Filter reports by branch and store, terminal, cashier, product and category."),
           ("Accounting per store", "Store-level daily journal vouchers mapped to your chart of accounts.")],
   faq=[("Can I manage more than one shop?", "Yes. Organise tills under stores and branches, scope staff access by location, and use branch and store filters in sales reporting.")]),
  "ar": dict(nav="إدارة الفروع", title="نظام كاشير متعدد الفروع للسلاسل في السعودية | سيڤورا POS",
   desc="أدر كل الفروع من لوحة واحدة: قوائم وأجهزة وصلاحيات لكل فرع، المبيعات حسب الفرع والكاشير، المخزون لكل موقع وقيود يومية لكل فرع.",
   h1="لوحة واحدة لكل الفروع",
   lead="أضف الفروع والأجهزة مع نموك. يحتفظ كل فرع بقائمته ومخزونه وصلاحيات موظفيه، وترى الإدارة كل ذلك في مكان واحد.",
   points=[("الفروع والأجهزة", "أدر المواقع، وسجّل الأجهزة، وامنح الصلاحيات حسب الدور والموقع."),
           ("قوائم وأسعار لكل فرع", "اضبط القوائم لكل فرع وقارن المبيعات بين المواقع."),
           ("المبيعات حسب الفرع والساعة والكاشير", "صفِّ التقارير حسب الفرع والمتجر والجهاز والكاشير والمنتج والفئة."),
           ("محاسبة لكل فرع", "قيود يومية لكل فرع مرتبطة بدليل الحسابات.")],
   faq=[("هل يمكنني إدارة أكثر من فرع؟", "نعم. نظّم الأجهزة تحت المتاجر والفروع، وحدد صلاحيات الموظفين حسب الموقع، واستخدم فلاتر الفروع في تقارير المبيعات.")])}),
 ("ai", "ai-report-builder", "dashboard", "feature", {
  "en": dict(nav="AI Report Builder", title="AI Report Builder: Ask Your Sales Data | Ceevora POS",
   desc="Ask plain-language questions about your sales with Ceevora's optional AI Report Builder. Filter by date and location and export results. For Saudi cafés, restaurants and shops.",
   h1="Ask your sales a question",
   lead="Type a question about sales in plain language and get the report, filtered by date and location, ready to export. The AI Report Builder is an optional reporting module.",
   points=[("Plain-language questions", "Ask about sales the way you would ask your manager, without building the report by hand."),
           ("Date and location filters", "Narrow any answer to a date range or a set of shops."),
           ("Export the result", "Export supported results to share with your team or accountant.")],
   faq=[("Is the AI Report Builder included?", "It is an optional reporting module. Ask about it when you book your demo.")]),
  "ar": dict(nav="منشئ التقارير بالذكاء الاصطناعي", title="منشئ التقارير بالذكاء الاصطناعي: اسأل بيانات مبيعاتك | سيڤورا POS",
   desc="اطرح أسئلة عن مبيعاتك بلغة بسيطة مع منشئ التقارير الاختياري في سيڤورا. صفِّ حسب التاريخ والموقع وصدّر النتائج. للمقاهي والمطاعم والمحلات في السعودية.",
   h1="اسأل مبيعاتك سؤالًا",
   lead="اكتب سؤالًا عن المبيعات بلغة بسيطة واحصل على التقرير مصفّى حسب التاريخ والموقع وجاهزًا للتصدير. منشئ التقارير بالذكاء الاصطناعي وحدة تقارير اختيارية.",
   points=[("أسئلة بلغة بسيطة", "اسأل عن المبيعات كما تسأل مديرك، دون بناء التقرير يدويًا."),
           ("فلاتر التاريخ والموقع", "حدد أي إجابة بفترة زمنية أو مجموعة فروع."),
           ("صدّر النتيجة", "صدّر النتائج المدعومة لمشاركتها مع فريقك أو محاسبك.")],
   faq=[("هل منشئ التقارير بالذكاء الاصطناعي مشمول؟", "هو وحدة تقارير اختيارية. اسأل عنه عند حجز العرض التوضيحي.")])}),
 ("zatca", "zatca-e-invoicing", "jv_details", "guide", {
  "en": dict(nav="ZATCA e-invoicing guide", title="ZATCA E-Invoicing (Fatoora) Guide for Saudi Shops | Ceevora POS",
   desc="A plain guide to ZATCA e-invoicing in Saudi Arabia: Phase 1 generation, Phase 2 integration waves, what changes at the till and what to ask your POS provider.",
   h1="ZATCA e-invoicing: a plain guide for cafés, restaurants and shops",
   lead="Saudi Arabia's e-invoicing rules (known as Fatoora) apply to VAT-registered businesses. This guide explains the two phases and the questions to ask before you choose or change a POS. It is general information, not tax advice: always check the official rules on zatca.gov.sa.",
   points=[("Phase 1: Generation (from 4 December 2021)", "VAT-registered businesses must issue and keep invoices electronically through a compliant solution. Handwritten and simple text-editor invoices are no longer accepted. Simplified tax invoices, the receipts you give walk-in customers, carry a QR code."),
           ("Phase 2: Integration (from 1 January 2023, in waves)", "The invoicing solution connects to ZATCA's Fatoora platform. ZATCA brings businesses in by waves based on revenue and notifies each one ahead of its date. Standard (business-to-business) invoices are cleared by ZATCA before they are shared; simplified invoices are reported shortly after the sale."),
           ("What changes at the till", "Every receipt must come from the compliant system, with the right VAT and QR code. Paper workarounds during an outage need a plan, so ask how offline sales are handled."),
           ("What to ask your POS provider", "Which phase and wave the provider supports for your business, how onboarding with ZATCA works, how offline sales are reported later, and how VAT reports reconcile to your accounts."),
           ("Where Ceevora fits", "Ceevora sales reports include VAT, and receipts trace back to daily journal vouchers. Share your ZATCA requirements with us and we will confirm the supported configuration and onboarding scope for your business.")],
   faq=[("Who has to follow ZATCA e-invoicing?", "VAT-registered persons in Saudi Arabia. Check zatca.gov.sa for the rules and exemptions that apply to you."),
        ("How do I know when Phase 2 applies to my business?", "ZATCA notifies businesses in advance of their integration wave. Check zatca.gov.sa and your ZATCA account for your date.")]),
  "ar": dict(nav="دليل الفوترة الإلكترونية (فاتورة)", title="دليل الفوترة الإلكترونية من الزكاة والضريبة (فاتورة) | سيڤورا POS",
   desc="دليل مبسط للفوترة الإلكترونية في السعودية: المرحلة الأولى (الإصدار)، موجات المرحلة الثانية (الربط والتكامل)، ما يتغير عند الكاشير وما تسأل عنه مزوّد نقاط البيع.",
   h1="الفوترة الإلكترونية (فاتورة): دليل مبسط للمقاهي والمطاعم والمحلات",
   lead="تنطبق قواعد الفوترة الإلكترونية في السعودية (فاتورة) على المسجلين في ضريبة القيمة المضافة. يشرح هذا الدليل المرحلتين والأسئلة التي تطرحها قبل اختيار نظام نقاط بيع أو تغييره. هذه معلومات عامة وليست استشارة ضريبية، فراجع دائمًا القواعد الرسمية على zatca.gov.sa.",
   points=[("المرحلة الأولى: الإصدار (من 4 ديسمبر 2021)", "يجب على المسجلين في ضريبة القيمة المضافة إصدار الفواتير وحفظها إلكترونيًا عبر حل متوافق، ولم تعد الفواتير المكتوبة يدويًا أو بمحرر نصوص بسيط مقبولة. وتحمل الفاتورة الضريبية المبسطة، أي إيصال العميل في المتجر، رمز الاستجابة السريعة (QR)."),
           ("المرحلة الثانية: الربط والتكامل (من 1 يناير 2023 على موجات)", "يرتبط حل الفوترة بمنصة فاتورة التابعة للهيئة. وتُدخل الهيئة المنشآت على موجات بحسب الإيرادات، وتُبلغ كل منشأة قبل موعدها. وتُعتمد الفواتير الضريبية القياسية (بين المنشآت) من الهيئة قبل مشاركتها، بينما يُبلَّغ عن الفواتير المبسطة بعد البيع بوقت قصير."),
           ("ما يتغير عند الكاشير", "يجب أن يصدر كل إيصال من النظام المتوافق بضريبة صحيحة ورمز QR. وتحتاج الحلول الورقية وقت الانقطاع إلى خطة، فاسأل كيف تُعالج المبيعات دون اتصال."),
           ("ما تسأل عنه مزوّد نقاط البيع", "أي مرحلة وموجة يدعمها المزوّد لمنشأتك، وكيف يتم التسجيل مع الهيئة، وكيف يُبلَّغ عن المبيعات دون اتصال لاحقًا، وكيف تتطابق تقارير الضريبة مع حساباتك."),
           ("أين يأتي دور سيڤورا", "تتضمن تقارير مبيعات سيڤورا ضريبة القيمة المضافة، وتصل الإيصالات إلى القيود اليومية. شاركنا متطلباتك للفوترة الإلكترونية وسنؤكد الإعداد المدعوم ونطاق التسجيل لمنشأتك.")],
   faq=[("من يجب عليه الالتزام بالفوترة الإلكترونية؟", "المسجلون في ضريبة القيمة المضافة في السعودية. راجع zatca.gov.sa للقواعد والاستثناءات التي تنطبق عليك."),
        ("كيف أعرف متى تنطبق المرحلة الثانية على منشأتي؟", "تُبلغ الهيئة المنشآت مسبقًا بموجة الربط الخاصة بها. راجع zatca.gov.sa وحسابك لدى الهيئة لمعرفة موعدك.")])}),
]

UI = {
 "en": dict(sol="Solutions", home="Home", demo="Book a demo", other="العربية", flag="sa", olang="ar", types="Who it's for", features="Features", guides="Guides",
            what="What you get", cta_t="See it on your kind of shop", cta_b="Tell us how many shops and registers you run. We will walk through a sale, shift close, stock transfer and daily journal voucher.",
            faq="Common questions", more="More from Ceevora POS", tag="Point of sale and store operations for Saudi Arabia", rights="All rights reserved.", contact="Contact", shot="Ceevora POS screen", tour="Watch the tour"),
 "ar": dict(sol="الحلول", home="الرئيسية", demo="احجز عرضًا", other="English", flag="ca", olang="en", types="لمن هذا النظام", features="المزايا", guides="أدلة",
            what="ما الذي تحصل عليه", cta_t="شاهده على نوع متجرك", cta_b="أخبرنا بعدد الفروع والأجهزة لديك، وسنعرض لك عملية بيع وإغلاق وردية وتحويل مخزون وقيدًا يوميًا.",
            faq="أسئلة شائعة", more="المزيد من سيڤورا POS", tag="نقاط البيع وعمليات المتاجر في السعودية", rights="جميع الحقوق محفوظة.", contact="تواصل معنا", shot="شاشة من سيڤورا POS", tour="شاهد الجولة"),
}


def url(lang, slug=""):
    return SITE + ("ar/" if lang == "ar" else "") + (slug + "/" if slug else "")


def shot(lang, k, R, alt):
    w, h = Image.open(f"assets/{'ar/' if lang == 'ar' else ''}cevora-{k}{'-1600' if lang == 'ar' else ''}.webp").size
    if lang == "ar":
        srcset = ", ".join(f"{R}assets/ar/cevora-{k}-{w}.webp {w}w" for w in AR_W)
        return f'<img src="{R}assets/ar/cevora-{k}-1600.webp" srcset="{srcset}" sizes="(max-width: 1212px) 100vw, 1180px" alt="{E(alt)}" width="{w}" height="{h}" fetchpriority="high" decoding="async">'
    return (f'<img src="{R}assets/cevora-{k}.webp" srcset="{R}assets/cevora-{k}-960.webp 960w, {R}assets/cevora-{k}.webp {w}w" '
            f'sizes="(max-width: 1212px) 100vw, 1180px" alt="{E(alt)}" width="{w}" height="{h}" fetchpriority="high" decoding="async">')


def links(lang, R, here=None):
    groups = {}
    for key, slug, _, g, T in PAGES:
        if slug != here:
            groups.setdefault(g, []).append(f'<a href="{R}{"ar/" if lang == "ar" else ""}{slug}/">{E(T[lang]["nav"])}</a>')
    U = UI[lang]
    return "".join(f'<div><h3>{U[n]}</h3>{"".join(groups[g])}</div>' for g, n in (("type", "types"), ("feature", "features"), ("guide", "guides")) if g in groups)


def navdd(lang, R):
    """Phone menu: a <details> group inside the menu."""
    return f'<details class="navdd"><summary>{UI[lang]["sol"]}</summary><div class="navdd-panel">{links(lang, R)}</div></details>'


def navbtn(lang):
    return f'<button class="navdd-btn" type="button" aria-expanded="false" aria-controls="solPanel">{UI[lang]["sol"]}</button>'


def navpanel(lang, R):
    """Top-bar menu panel, placed after </header> because the glass bar clips anything inside it."""
    return (f'<div class="navdd-panel" id="solPanel">{links(lang, R)}</div>'
            '<script>(function(){var b=document.querySelector(".navdd-btn"),p=document.getElementById("solPanel");if(!b||!p)return;'
            'p.querySelectorAll("h3,a").forEach(function(x,i){x.style.setProperty("--i",i)});function s(o){if(o){var r=b.getBoundingClientRect();p.style.setProperty("--ox",(r.left+r.width/2-(p.offsetLeft-p.offsetWidth/2))+"px")}p.classList.toggle("open",o);b.setAttribute("aria-expanded",o)}function on(){return p.classList.contains("open")}'
            'b.addEventListener("click",function(e){e.stopPropagation();s(!on())});'
            'document.addEventListener("click",function(e){if(on()&&!p.contains(e.target))s(false)});'
            'document.addEventListener("keydown",function(e){if(e.key==="Escape"&&on()){s(false);b.focus()}})})()</script>')


def splice_after(text, start, end, block, pattern):
    """Replace start..end markers, or insert the block right after the first regex match on the first run."""
    if start in text:
        return re.sub(re.escape(start) + ".*?" + re.escape(end), lambda m: start + block + end, text, flags=re.S)
    text, n = re.subn(pattern, lambda m: m.group(0) + start + block + end, text, count=1, flags=re.S)
    assert n == 1, f"anchor missing: {pattern}"
    return text


def page(lang, key, slug, k, T):
    U, P = UI[lang], T[lang]
    R = "../../" if lang == "ar" else "../"
    home = f'{R}{"ar/" if lang == "ar" else ""}'
    other = f'{R}{"" if lang == "ar" else "ar/"}{slug}/'
    me = url(lang, slug)
    ld = [{"@context": "https://schema.org", "@type": "WebPage", "name": P["title"], "description": P["desc"], "url": me, "inLanguage": lang,
           "isPartOf": {"@type": "WebSite", "name": "Ceevora POS", "url": SITE}, "about": {"@type": "SoftwareApplication", "name": "Ceevora POS", "url": SITE},
           "publisher": {"@id": SITE + "#org"}, "primaryImageOfPage": url("en") + ("assets/ar/cevora-%s-1600.webp" % k if lang == "ar" else "assets/cevora-%s.webp" % k)},
          {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
              {"@type": "ListItem", "position": 1, "name": U["home"], "item": url(lang)},
              {"@type": "ListItem", "position": 2, "name": P["nav"], "item": me}]},
          {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
              {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in P["faq"]]}]
    if key == "zatca":
        ld[0]["@type"] = "Article"; ld[0]["headline"] = P["h1"]; ld[0]["author"] = {"@id": SITE + "#org"}; ld[0]["dateModified"] = "2026-12-04"
    og = f"{SITE}assets/og-{lang}.jpg?v=3"
    pts = "".join(f'<article class="mod"><h3>{E(h)}</h3><p>{E(p)}</p></article>' for h, p in P["points"])
    faq = "".join(f"<details><summary>{E(q)}</summary><p>{E(a)}</p></details>" for q, a in P["faq"])
    return f"""<!doctype html>
<html lang="{lang}" dir="{"rtl" if lang == "ar" else "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{E(P["title"])}</title>
<meta name="description" content="{E(P["desc"])}">
<link rel="canonical" href="{me}">
<link rel="alternate" hreflang="en" href="{url("en", slug)}">
<link rel="alternate" hreflang="ar" href="{url("ar", slug)}">
<link rel="alternate" hreflang="x-default" href="{url("en", slug)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="{"article" if key == "zatca" else "website"}"><meta property="og:site_name" content="Ceevora POS"><meta property="og:url" content="{me}">
<meta property="og:title" content="{E(P["title"])}"><meta property="og:description" content="{E(P["desc"])}">
<meta property="og:image" content="{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:locale" content="{"ar_SA" if lang == "ar" else "en_US"}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{og}">
<meta name="theme-color" content="#0b2629" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="{R}favicon.ico?v=2" sizes="any"><link rel="icon" href="{R}assets/favicon.svg?v=2" type="image/svg+xml"><link rel="apple-touch-icon" href="{R}assets/apple-touch-icon.png?v=2">
<script>(function(){{try{{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}}catch(e){{}}}})()</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<link rel="stylesheet" href="{R}style.css?v=20261204g">
<style>.nav-end{{margin-inline-start:auto}}.hero h1{{margin-bottom:18px}}.hero-shot img{{--tilt:0deg}}.hero .wrap+.wrap{{margin-top:36px}}.hero h1{{margin-top:8px}}.lp-links{{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:24px}}.lp-links a{{display:block;padding:4px 0}}.lp-links h3{{margin:0 0 6px;font-size:.95rem}}.foot-grid h3{{margin:0 0 10px;font-size:.95rem}}</style>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<script defer src="{R}assets/hit.js?v=1"></script>
</head>
<body>
<a class="skip" href="#main">{"تخطَّ إلى المحتوى" if lang == "ar" else "Skip to content"}</a>
<header class="nav lg lg-bar" id="top">
  <a href="{home}" class="brand" aria-label="Ceevora POS {U["home"]}"><img class="logo-l" src="{R}assets/logo.svg" alt="Ceevora" width="130" height="30"><img class="logo-d" src="{R}assets/logo-dark.svg" alt="" width="130" height="30"></a>
  <div class="nav-end">
    <a class="navhome" href="{home}" aria-label="{U["home"]}" title="{U["home"]}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg></a>
    {navbtn(lang)}
    <a class="lang lg-chip" href="{other}" lang="{U["olang"]}" hreflang="{U["olang"]}" onclick="try{{localStorage.setItem('lang','{U["olang"]}')}}catch(e){{}}"><img src="{R}assets/flags/{U["flag"]}.svg" alt="" width="27" height="18"><span>{U["other"]}</span></a>
    <a class="btn btn-solid nav-cta" href="{home}#contact">{U["demo"]}</a>
  </div>
</header>
{navpanel(lang, R)}
<main id="main">
<section class="hero">
  <div class="blobs" aria-hidden="true"><i></i></div>
  <div class="wrap">
    <h1>{E(P["h1"])}</h1>
    <p class="lead">{E(P["lead"])}</p>
    <div class="ctas"><a class="btn btn-solid" href="{home}#contact" data-note="{E(P["nav"])}">{U["demo"]}</a><a class="btn lg lg-btn" href="{home}#video">{U["tour"]}</a></div>
  </div>
  <div class="wrap"><figure class="hero-shot lg lg-pane">{shot(lang, k, R, U["shot"] + ": " + P["nav"])}</figure></div>
</section>
<section class="sec light"><div class="wrap"><h2>{U["what"]}</h2><div class="grid">{pts}</div></div></section>
<section class="sec" id="faq"><div class="wrap"><h2>{U["faq"]}</h2>{faq}</div></section>
<section class="sec dark"><div class="blobs" aria-hidden="true"><i></i></div><div class="wrap"><h2>{U["cta_t"]}</h2><p class="intro">{U["cta_b"]}</p><div class="ctas"><a class="btn btn-solid" href="{home}#contact">{U["demo"]}</a></div></div></section>
<section class="sec"><div class="wrap"><h2>{U["more"]}</h2><div class="lp-links">{links(lang, R, slug)}</div></div></section>
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div><img class="logo-l" src="{R}assets/logo.svg" alt="Ceevora" width="120" height="28" loading="lazy"><img class="logo-d" src="{R}assets/logo-dark.svg" alt="" width="120" height="28" loading="lazy"><p>{U["tag"]}</p></div>
    <div><h3>{U["contact"]}</h3><a href="{home}#contact">{U["demo"]}</a><a href="mailto:info@ceevora.com">info@ceevora.com</a></div>
  </div>
  <p class="wrap copy"><span class="rights"><bdi>© 2026 Ceevora POS.</bdi> {U["rights"]}</span></p>
</footer>
</body>
</html>
"""


def splice(text, start, end, block, before):
    """Replace start..end markers, or insert the block before `before` on the first run."""
    if start in text:
        return re.sub(re.escape(start) + ".*?" + re.escape(end), lambda m: start + block + end, text, flags=re.S)
    assert before in text, f"anchor missing: {before}"
    return text.replace(before, start + block + end + before, 1)


if __name__ == "__main__":
    for key, slug, k, g, T in PAGES:
        for lang in ("en", "ar"):
            assert Path(f"assets/{'ar/' if lang == 'ar' else ''}cevora-{k}{'-1600' if lang == 'ar' else ''}.webp").exists(), (lang, k)
            d = Path(("ar/" if lang == "ar" else "") + slug)
            d.mkdir(parents=True, exist_ok=True)
            (d / "index.html").write_text(page(lang, key, slug, k, T), encoding="utf-8", newline="\n")
    # home footers link to every landing page (internal links are how Google finds and ranks them)
    for f, lang in (("index.html", "en"), ("ar/index.html", "ar")):
        p = Path(f)
        R = "../" if lang == "ar" else ""
        t = splice(p.read_text(encoding="utf-8"), "<!--lp-->", "<!--/lp-->", links(lang, R), '<div><h4 data-t="help">')
        # the same pages in the top bar (desktop) and the phone menu
        t = splice_after(t, "<!--nd-->", "<!--/nd-->", navbtn(lang), r'<nav class="nav-links"[^>]*>(?:\s*<a [^>]*>[^<]*</a>){2}')
        t = splice_after(t, "<!--nm-->", "<!--/nm-->", navdd(lang, R), r'<nav class="mnav[^>]*>(?:\s*<a [^>]*>[^<]*</a>){2}')
        t = splice_after(t, "<!--np-->", "<!--/np-->", navpanel(lang, R), r'</header>')
        p.write_text(t, encoding="utf-8", newline="\n")
    # sitemap: one <url> per page pair with hreflang
    sm = Path("sitemap.xml")
    urls = "".join(
        f'\n  <url><loc>{url(lang, slug)}</loc><lastmod>2026-12-04</lastmod>'
        f'<xhtml:link rel="alternate" hreflang="en" href="{url("en", slug)}"/><xhtml:link rel="alternate" hreflang="ar" href="{url("ar", slug)}"/>'
        f'<xhtml:link rel="alternate" hreflang="x-default" href="{url("en", slug)}"/></url>'
        for _, slug, _, _, _ in PAGES for lang in ("en", "ar"))
    sm.write_text(splice(sm.read_text(encoding="utf-8"), "<!--lp-->", "<!--/lp-->", urls + "\n", "</urlset>"), encoding="utf-8", newline="\n")
    ll = Path("llms.txt")
    lst = "\n## Pages\n\n" + "".join(f'- {T["en"]["nav"]}: {url("en", slug)} (Arabic: {url("ar", slug)})\n' for _, slug, _, _, T in PAGES)
    ll.write_text(splice(ll.read_text(encoding="utf-8"), "<!--lp-->", "<!--/lp-->", lst, "## Media"), encoding="utf-8", newline="\n")
    print(f"wrote {len(PAGES) * 2} landing pages")
