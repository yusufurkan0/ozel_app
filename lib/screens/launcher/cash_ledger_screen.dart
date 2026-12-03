import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../services/inactivity_help_service.dart';
import '../../services/ocr_translation_service.dart';
import '../../services/teacher_sync_service.dart';
import '../../theme/app_theme.dart';
import '../../widgets/module_guide_dialog.dart';

class CashLedgerScreen extends StatefulWidget {
  const CashLedgerScreen({super.key});

  /// Türk fiyat metnini (örn: "25", "25,00", "24,90", "1.449,50") double tutara çevirir.
  static double? parsePriceInput(String input) {
    final cleaned = input
        .trim()
        .replaceAll('₺', '')
        .replaceAll('TL', '')
        .replaceAll('tl', '')
        .replaceAll(' ', '');
    if (cleaned.isEmpty) return null;

    String normalized = cleaned;
    if (cleaned.contains(',') && cleaned.contains('.')) {
      normalized = cleaned.replaceAll('.', '').replaceAll(',', '.');
    } else if (cleaned.contains(',')) {
      normalized = cleaned.replaceAll(',', '.');
    } else if (RegExp(r'^\d{1,3}(\.\d{3})+$').hasMatch(cleaned)) {
      normalized = cleaned.replaceAll('.', '');
    }
    final value = double.tryParse(normalized);
    if (value == null || value <= 0) return null;
    return value;
  }

  /// Kuruşlu (küsuratlı) fiyatı bir üst tam TL'ye yuvarlar; tam fiyatlarda yuvarlama yapmaz.
  /// Örn: 25 -> 25, 25.00 -> 25, 95.00 -> 95, 24.90 -> 25, 19.50 -> 20.
  static int roundCashPrice(double price) {
    if (price <= 0) return 0;
    final kurus = (price * 100).round();
    final lira = kurus ~/ 100;
    final remainderKurus = kurus % 100;
    return remainderKurus > 0 ? lira + 1 : lira;
  }

  /// Fiyatı Türkçe biçimde yazar ("25" veya "24,90").
  static String formatPriceTr(num price) {
    final kurus = (price.toDouble() * 100).round();
    if (kurus % 100 == 0) {
      return '${kurus ~/ 100}';
    }
    final lira = kurus ~/ 100;
    final rem = (kurus % 100).toString().padLeft(2, '0');
    return '$lira,$rem';
  }

  @override
  State<CashLedgerScreen> createState() => _CashLedgerScreenState();
}

class _CashLedgerScreenState extends State<CashLedgerScreen> {
  final FlutterTts _tts = FlutterTts();
  late InactivityHelpService _inactivityHelp;

  // Cüzdandaki banknot adetleri (200, 100, 50, 20, 10, 5, 1 TL)
  final Map<int, int> _walletCounts = {
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    5: 0,
    1: 0,
  };

  int get _totalWalletBalance {
    int sum = 0;
    _walletCounts.forEach((val, count) => sum += val * count);
    return sum;
  }

  int get _effectiveBillAmount =>
      (_scannedReceiptTotal != null
          ? CashLedgerScreen.roundCashPrice(_scannedReceiptTotal!)
          : _totalRoundedBill);

  bool get _isMoneyInsufficient => _totalWalletBalance < _effectiveBillAmount;

  int get _missingMoneyAmount =>
      _isMoneyInsufficient ? (_effectiveBillAmount - _totalWalletBalance) : 0;

  int get _currentCartTotal =>
      _cartItems.fold<int>(0, (sum, item) => sum + (item['roundedPrice'] as int));

  bool get _isCartMoneyInsufficient =>
      _cartItems.isNotEmpty && (_currentCartTotal > _totalWalletBalance);

  int get _cartMissingMoneyAmount =>
      _isCartMoneyInsufficient ? (_currentCartTotal - _totalWalletBalance) : 0;

  void _recalculatePaymentPlan(int targetAmount) {
    final paymentPlan = _calculateOptimalPayment(targetAmount);
    int totalPaid = 0;
    paymentPlan.forEach((val, count) => totalPaid += val * count);
    setState(() {
      _totalRoundedBill = targetAmount;
      _suggestedPaymentNotes = paymentPlan;
      _totalGivenMoney = totalPaid;
      _changeDue = totalPaid >= targetAmount ? (totalPaid - targetAmount) : 0;
    });
  }

  // Alışveriş Modu Durumları
  bool _isShoppingMode = false;
  final List<Map<String, dynamic>> _cartItems = [];
  final List<Map<String, dynamic>> _shoppingHistory = [];
  bool _showPaymentGuidance = false;
  Map<int, int> _suggestedPaymentNotes = {};
  int _totalRoundedBill = 0;
  int _totalGivenMoney = 0;
  int _changeDue = 0;

  // Fiş Tarama & Görsel İşleme Durumları
  String? _scannedReceiptImage;
  double? _scannedReceiptTotal;
  List<double> _receiptCandidates = [];
  bool _isScanningReceipt = false;

  // Fiyat Etiketi Tarama Durumları

  // Haftalık ve Sabah Rutini Durumları
  String _currentWeekLabel = '';
  bool _showMorningBanner = true;

  final List<Map<String, dynamic>> _denominations = [
    {
      'val': 200,
      'name': '200 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_200_note.jpg',
      'color': const Color(0xFF9333EA),
    },
    {
      'val': 100,
      'name': '100 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_100_note.jpg',
      'color': const Color(0xFF0284C7),
    },
    {
      'val': 50,
      'name': '50 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_50_note.jpg',
      'color': const Color(0xFFEA580C),
    },
    {
      'val': 20,
      'name': '20 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_20_note.jpg',
      'color': const Color(0xFF16A34A),
    },
    {
      'val': 10,
      'name': '10 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_10_note.jpg',
      'color': const Color(0xFFDC2626),
    },
    {
      'val': 5,
      'name': '5 TL',
      'sub': 'Banknot',
      'isCoin': false,
      'image': 'assets/images/tl_5_note.jpg',
      'color': const Color(0xFF854D0E),
    },
    {
      'val': 1,
      'name': '1 TL',
      'sub': 'Madeni Para',
      'isCoin': true,
      'image': 'assets/images/tl_1_coin.jpg',
      'color': const Color(0xFFD97706),
    },
  ];

  @override
  void initState() {
    super.initState();
    _initTts();
    _inactivityHelp = InactivityHelpService();
    _loadWalletData();
    ModuleGuideHelper.showOnScreenOpen(context, 'cash_ledger');
  }

  void _initTts() async {
    try {
      await _tts.setLanguage('tr-TR');
      await _tts.setSpeechRate(0.5);
    } catch (_) {}
  }

  void _speak(String text) async {
    // Otomatik konuşan bot sesi kaldırıldı; kullanıcı üstteki ses (🔊) ikonundan isteğe bağlı dinleyebilir.
  }

  String _calculateCurrentWeekLabel() {
    final now = DateTime.now();
    final monday = now.subtract(Duration(days: now.weekday - 1));
    final sunday = monday.add(const Duration(days: 6));
    const months = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    return '${monday.day} ${months[monday.month]} - ${sunday.day} ${months[sunday.month]} Haftası';
  }

  void _showStartOfWeekReminderDialog() {
    _speak('Yeni hafta başladı! Hadi cüzdanındaki paraları sayalım, kâğıt paraların resimlerine bakarak cüzdanını güncelle.');

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(Icons.calendar_today_rounded, color: Color(0xFF16A34A), size: 28),
            SizedBox(width: 8),
            Expanded(
              child: Text(
                'Yeni Hafta Başladı! 📅',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFF0FDF4),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFBBF7D0)),
              ),
              child: Text(
                '$_currentWeekLabel için haftalık cüzdan sayımı zamanı!\n\nCüzdanındaki paraları kâğıt paraların resimlerine bakarak işaretle ve haftaya hazır başla.',
                style: const TextStyle(fontSize: 13.5, color: Color(0xFF166534), height: 1.4, fontWeight: FontWeight.w600),
              ),
            ),
          ],
        ),
        actions: [
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF16A34A),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Paralarımı Say & Başla ✅'),
          ),
        ],
      ),
    );
  }

  Widget _buildDenominationImage(String imagePath, {BoxFit fit = BoxFit.cover}) {
    final trimmed = imagePath.trim();
    if (trimmed.startsWith('data:image')) {
      try {
        final commaIdx = trimmed.indexOf(',');
        if (commaIdx != -1) {
          final bytes = base64Decode(trimmed.substring(commaIdx + 1));
          return Image.memory(bytes, fit: fit);
        }
      } catch (_) {}
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return Image.network(
        trimmed,
        fit: fit,
        errorBuilder: (_, _, _) => const Center(child: Text('💴', style: TextStyle(fontSize: 24))),
      );
    }
    return Image.asset(
      trimmed.isNotEmpty ? trimmed : 'assets/images/tl_200_note.jpg',
      fit: fit,
      errorBuilder: (_, _, _) => const Center(child: Text('💴', style: TextStyle(fontSize: 24))),
    );
  }

  Color _parseHexColor(String? hex, Color fallback) {
    if (hex == null || hex.trim().isEmpty) return fallback;
    final clean = hex.trim().replaceAll('#', '');
    final val = int.tryParse(clean.length == 6 ? 'FF$clean' : clean, radix: 16);
    return val != null ? Color(val) : fallback;
  }

  Future<void> _loadWalletData() async {
    try {
      final prefs = await SharedPreferences.getInstance();

      // Yönetim panelinden güncellenen veya yeni eklenen para/banknot görsellerini arka planda çek
      TeacherSyncService.instance.fetchAppModule('budgetSettings').then((remote) {
        if (remote is Map && remote['denominations'] is List) {
          final rList = remote['denominations'] as List;
          final parsed = <Map<String, dynamic>>[];
          for (final item in rList) {
            if (item is Map) {
              final v = int.tryParse(item['val']?.toString() ?? '0') ?? 0;
              if (v > 0) {
                parsed.add({
                  'val': v,
                  'name': item['name']?.toString() ?? '$v TL',
                  'sub': item['sub']?.toString() ?? (item['isCoin'] == true ? 'Madeni Para' : 'Kağıt Banknot'),
                  'isCoin': item['isCoin'] == true,
                  'image': item['image']?.toString() ?? 'assets/images/tl_200_note.jpg',
                  'color': _parseHexColor(item['color']?.toString(), const Color(0xFF16A34A)),
                });
              }
            }
          }
          if (parsed.isNotEmpty && mounted) {
            setState(() {
              _denominations
                ..clear()
                ..addAll(parsed);
              for (final d in _denominations) {
                final v = d['val'] as int;
                _walletCounts.putIfAbsent(v, () => 0);
              }
            });
          }
        }
      });

      final savedStr = prefs.getString('user_wallet_counts');
      if (savedStr != null && savedStr.isNotEmpty) {
        final Map<String, dynamic> decoded = jsonDecode(savedStr);
        setState(() {
          decoded.forEach((k, v) {
            final keyInt = int.tryParse(k);
            if (keyInt != null) {
              _walletCounts[keyInt] = v as int;
            }
          });
        });
      }

      // Yapılan Nakit Alışveriş Geçmişini Yükle
      final historyStr = prefs.getString('cash_ledger_shopping_history_v1');
      if (historyStr != null && historyStr.isNotEmpty) {
        try {
          final List<dynamic> decodedHist = jsonDecode(historyStr);
          setState(() {
            _shoppingHistory
              ..clear()
              ..addAll(decodedHist.whereType<Map>().map((e) => Map<String, dynamic>.from(e)));
          });
        } catch (_) {}
      }

      setState(() {
        _currentWeekLabel = _calculateCurrentWeekLabel();
      });

      // Haftalık kontrol: Yeni hafta başlangıcında hatırlatma
      final now = DateTime.now();
      final currentWeekKey = '${now.year}_W${((now.difference(DateTime(now.year, 1, 1)).inDays) / 7).floor() + 1}';
      final lastWeekKey = prefs.getString('user_wallet_last_week');

      if (lastWeekKey != currentWeekKey) {
        await prefs.setString('user_wallet_last_week', currentWeekKey);
        if (mounted) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            _showStartOfWeekReminderDialog();
          });
        }
      } else {
        // Sabah cüzdan kontrol yönergesi
        _speak('Günaydın! Cüzdanında ne kadar paran var hadi bakalım, paralarını say ve cüzdanını güncelle.');
      }
    } catch (_) {}
  }

  Future<void> _saveWalletData() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final Map<String, int> toSave = {};
      _walletCounts.forEach((k, v) => toSave[k.toString()] = v);
      await prefs.setString('user_wallet_counts', jsonEncode(toSave));
    } catch (_) {}
  }

  Future<void> _saveShoppingHistory() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cash_ledger_shopping_history_v1', jsonEncode(_shoppingHistory));
    } catch (_) {}
  }

  void _updateCount(int val, int delta) {
    _inactivityHelp.reset(context);
    setState(() {
      final current = _walletCounts[val] ?? 0;
      final updated = (current + delta).clamp(0, 99);
      _walletCounts[val] = updated;
    });
    _saveWalletData();
    _speak('$val Lira güncellendi. Toplam cüzdanında $_totalWalletBalance Türk Lirası var.');
  }

  // ─── ALIŞVERİŞ İŞLEMLERİ ───
  void _startShopping() {
    setState(() {
      _isShoppingMode = true;
      _cartItems.clear();
      _showPaymentGuidance = false;
      _suggestedPaymentNotes.clear();
      _totalRoundedBill = 0;
      _totalGivenMoney = 0;
      _changeDue = 0;
      _scannedReceiptImage = null;
      _scannedReceiptTotal = null;
      _isScanningReceipt = false;
    });
    _inactivityHelp.start(context);
    _speak('Alışveriş başladı! Aldığın ürünlerin virgülden önceki kısmını gir. Her ürün 1 lira yukarı yuvarlanarak hesaplanacaktır.');
  }

  void _showAddProductModal() {
    final nameCtrl = TextEditingController(text: 'Ürün ${_cartItems.length + 1}');
    final priceCtrl = TextEditingController();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final parsedPrice = CashLedgerScreen.parsePriceInput(priceCtrl.text);
          final previewRounded = parsedPrice != null ? CashLedgerScreen.roundCashPrice(parsedPrice) : 0;
          final isRoundedUp = parsedPrice != null && previewRounded > parsedPrice;

          return Padding(
            padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
            child: Container(
              constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.9),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              padding: const EdgeInsets.all(22),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text('Yeni Ürün Ekle 🛍️', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                        ),
                        IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(ctx)),
                      ],
                    ),
                    const SizedBox(height: 8),

                    // Kamerayla Fiyat Etiketi Tara Butonu
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: const Color(0xFF2563EB),
                          side: const BorderSide(color: Color(0xFF3B82F6), width: 1.5),
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        icon: const Icon(Icons.camera_alt_rounded, color: Color(0xFF2563EB)),
                        label: const Text('Fiyat Etiketini Kamerayla Tara 📸', style: TextStyle(fontWeight: FontWeight.bold)),
                        onPressed: () {
                          Navigator.pop(ctx);
                          _showPriceTagScanDialog();
                        },
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Yuvarlama İpucu Kartı
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: const Color(0xFFBFDBFE)),
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFF3B82F6), width: 2),
                            ),
                            child: const Column(
                              children: [
                                Text('25 TL → 25', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFF16A34A))),
                                Text('24,90 → 25', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFF2563EB))),
                              ],
                            ),
                          ),
                          const SizedBox(width: 12),
                          const Expanded(
                            child: Text(
                              'Tam tutar değişmez (25 → 25 TL).\nKuruş varsa üst liraya yuvarlanır (24,90 → 25 TL).',
                              style: TextStyle(fontSize: 12.5, color: Color(0xFF1E40AF), fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    TextField(
                      controller: nameCtrl,
                      maxLength: 50,
                      inputFormatters: [LengthLimitingTextInputFormatter(50)],
                      decoration: InputDecoration(
                        labelText: 'Ürün Adı',
                        hintText: 'Örn: Ekmek, Süt, Çikolata',
                        counterText: '',
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                    ),
                    const SizedBox(height: 12),

                    TextField(
                      controller: priceCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      autofocus: true,
                      maxLength: 10,
                      onChanged: (_) => setModalState(() {}),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
                        LengthLimitingTextInputFormatter(10),
                      ],
                      decoration: InputDecoration(
                        labelText: 'Ürün Fiyatı (TL)',
                        hintText: 'Örn: 25 veya 24,90',
                        prefixText: '₺ ',
                        counterText: '',
                        suffixText: parsedPrice != null
                            ? (isRoundedUp ? '➔ $previewRounded TL' : '= $previewRounded TL')
                            : 'TL',
                        suffixStyle: const TextStyle(color: Color(0xFF16A34A), fontWeight: FontWeight.bold),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                    ),
                    const SizedBox(height: 18),

                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF16A34A),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        icon: const Icon(Icons.add_shopping_cart_rounded),
                        label: Text(
                          parsedPrice != null ? 'Sepete Ekle ($previewRounded TL) ✅' : 'Sepete Ekle ✅',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                        onPressed: () {
                          final rawPrice = CashLedgerScreen.parsePriceInput(priceCtrl.text);
                          if (rawPrice != null && rawPrice > 0) {
                            final roundedPrice = CashLedgerScreen.roundCashPrice(rawPrice);
                            final itemName = nameCtrl.text.trim().isEmpty ? 'Ürün' : nameCtrl.text.trim();
                            setState(() {
                              _cartItems.add({
                                'name': itemName,
                                'rawPrice': rawPrice,
                                'roundedPrice': roundedPrice,
                              });
                            });
                            Navigator.pop(ctx);
                            _inactivityHelp.reset(context);
                            final newTotal = _cartItems.fold<int>(0, (sum, i) => sum + (i['roundedPrice'] as int));
                            if (newTotal > _totalWalletBalance) {
                              final missing = newTotal - _totalWalletBalance;
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  backgroundColor: const Color(0xFFDC2626),
                                  content: Text('PARA YETMEDİ! ₺$missing Eksik (Sepet: ₺$newTotal / Cüzdan: ₺$_totalWalletBalance) ❌'),
                                  duration: const Duration(seconds: 4),
                                ),
                              );
                            }
                          }
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  void _finishShopping() {
    if (_cartItems.isEmpty) {
      _speak('Sepetinde henüz ürün bulunmuyor.');
      return;
    }

    int totalRounded = 0;
    for (var item in _cartItems) {
      totalRounded += (item['roundedPrice'] as int);
    }

    // Cüzdandaki mevcut paralardan en uygun kombinasyonu seç
    final paymentPlan = _calculateOptimalPayment(totalRounded);

    int totalPaid = 0;
    paymentPlan.forEach((val, count) => totalPaid += val * count);

    setState(() {
      _showPaymentGuidance = true;
      _totalRoundedBill = totalRounded;
      _suggestedPaymentNotes = paymentPlan;
      _totalGivenMoney = totalPaid;
      _changeDue = totalPaid >= totalRounded ? (totalPaid - totalRounded) : 0;
    });

    _inactivityHelp.reset(context);
    if (_isMoneyInsufficient) {
      _speak(
        'Paramız yetmiyor! Cüzdanında $_totalWalletBalance Lira var, sepet tutarı $totalRounded Lira. $_missingMoneyAmount Lira eksik, paramız yetersiz!',
      );
    } else {
      _speak(
        'Alışveriş tamamlandı. Toplam harcamanız $totalRounded Türk Lirası. Cüzdanınızdan bu paraları vermelisiniz.',
      );
    }
  }

  /// Cüzdandaki paralarla toplam tutarı karşılayacak banknot kombinasyonu
  Map<int, int> _calculateOptimalPayment(int targetAmount) {
    final Map<int, int> chosen = {};
    int remaining = targetAmount;

    // Kopya cüzdan
    final available = Map<int, int>.from(_walletCounts);
    final sortedVals = [200, 100, 50, 20, 10, 5, 1];

    for (int val in sortedVals) {
      if (remaining <= 0) break;
      int availCount = available[val] ?? 0;
      if (availCount > 0) {
        int need = (remaining / val).floor();
        int take = need > availCount ? availCount : need;
        if (take > 0) {
          chosen[val] = take;
          remaining -= val * take;
          available[val] = availCount - take;
        }
      }
    }

    // Eğer tam yetmediyse en küçük büyük banknottan 1 adet daha al
    if (remaining > 0) {
      for (int val in sortedVals.reversed) {
        int availCount = available[val] ?? 0;
        if (availCount > 0 && val >= remaining) {
          chosen[val] = (chosen[val] ?? 0) + 1;
          remaining -= val;
          break;
        }
      }
    }

    return chosen;
  }

  // ─── KAMERAYLA FİYAT ETİKETİ TARA (GÖRÜNTÜ İŞLEME - OCR) ───
  void _showPriceTagScanDialog() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.85),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        padding: const EdgeInsets.all(22),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Row(
                      children: [
                        Icon(Icons.camera_alt_rounded, color: Color(0xFF2563EB)),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Fiyat Etiketi Tara 📸',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(ctx)),
                ],
              ),
              const SizedBox(height: 8),
              const Text(
                'Market rafındaki fiyat etiketini veya ürün barkodundaki fiyatı kameraya göstererek okutun:',
                style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 16),
              ListTile(
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.camera_alt_rounded, color: Color(0xFF2563EB)),
                ),
                title: const Text('Kamerayı Başlat (Canlı Çekim) 📷', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Fiyat etiketini net görecek şekilde fotoğrafla'),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE2E8F0))),
                onTap: () {
                  Navigator.pop(ctx);
                  _processPriceTagFromImage(ImageSource.camera);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _processPriceTagFromImage(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final photo = await picker.pickImage(
        source: source,
        maxWidth: 2400,
        maxHeight: 3200,
        imageQuality: 95,
      );
      if (photo == null) return;

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Row(
              children: [
                SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                ),
                SizedBox(width: 12),
                Text('🔍 Fiyat etiketi taranıyor...', style: TextStyle(fontWeight: FontWeight.bold)),
              ],
            ),
            duration: Duration(seconds: 6),
            backgroundColor: Color(0xFF2563EB),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }

      final scanResult = await OcrTranslationService().scanPriceTagOrReceipt(photo.path);
      if (mounted) ScaffoldMessenger.of(context).hideCurrentSnackBar();

      final rawPrice = scanResult.primaryPrice ?? 0.0;
      final roundedPrice = CashLedgerScreen.roundCashPrice(rawPrice);

      if (!mounted) return;
      _showDetectedPriceTagConfirmation(
        imagePath: photo.path,
        rawText: scanResult.rawText,
        name: scanResult.detectedName,
        rawPrice: rawPrice,
        roundedPrice: roundedPrice,
        candidates: scanResult.candidates,
        isReceipt: scanResult.isReceipt,
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).hideCurrentSnackBar();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Fotoğraf taranırken hata oluştu. Lütfen tekrar deneyin veya elle ekleyin. ($e)'),
            backgroundColor: const Color(0xFFDC2626),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  void _showDetectedPriceTagConfirmation({
    required String? imagePath,
    required String rawText,
    required String name,
    required double rawPrice,
    required int roundedPrice,
    List<double> candidates = const [],
    bool isReceipt = false,
  }) {
    final detectedIsReceipt = isReceipt || name.contains('Fişi') || name.contains('🧾');

    final nameCtrl = TextEditingController(text: name);
    final priceCtrl = TextEditingController(
      text: rawPrice > 0 ? CashLedgerScreen.formatPriceTr(rawPrice) : '',
    );

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setModalState) {
          final currentRaw = CashLedgerScreen.parsePriceInput(priceCtrl.text) ?? 0.0;
          final currentRounded = CashLedgerScreen.roundCashPrice(currentRaw);
          final isRoundedUp = currentRaw > 0 && currentRounded > currentRaw;

          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
            title: Row(
              children: [
                Icon(
                  currentRaw > 0
                      ? (detectedIsReceipt ? Icons.receipt_long_rounded : Icons.camera_alt_rounded)
                      : Icons.warning_amber_rounded,
                  color: currentRaw > 0 ? const Color(0xFF2563EB) : const Color(0xFFD97706),
                  size: 24,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text(
                      currentRaw > 0
                          ? (detectedIsReceipt ? 'Alışveriş Fişi Okundu! 🧾' : 'Fiyat Etiketi Okundu! 📸')
                          : 'Fiyat Net Okunamadı ⚠️',
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17),
                    ),
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (!kIsWeb && imagePath != null && File(imagePath).existsSync())
                    Center(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(16),
                        child: Image.file(File(imagePath), height: 140, fit: BoxFit.cover),
                      ),
                    )
                  else
                    Container(
                      width: double.infinity,
                      constraints: const BoxConstraints(maxHeight: 110),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: const Color(0xFFBFDBFE)),
                      ),
                      child: SingleChildScrollView(
                        child: Column(
                          children: [
                            const Icon(Icons.qr_code_scanner_rounded, size: 24, color: Color(0xFF2563EB)),
                            const SizedBox(height: 4),
                            Text(
                              rawText.isNotEmpty ? rawText.trim() : 'Etiket metni okunamadı — lütfen yakından tekrar çekin veya aşağıya yazın.',
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 11, color: Color(0xFF1E3A8A)),
                            ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),

                  // Bulunan Alternatif Fiyat Adayları (Tek Dokunuşla Seç)
                  if (candidates.length > 1) ...[
                    const Text(
                      'Etikette Bulunan Fiyatlar (Gerekirse Değiştir):',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF475569)),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: candidates.map((cand) {
                        final candLabel = CashLedgerScreen.formatPriceTr(cand);
                        final isSelected = (currentRaw - cand).abs() < 0.005;
                        return ChoiceChip(
                          label: Text(
                            '$candLabel TL',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 12.5,
                              color: isSelected ? Colors.white : const Color(0xFF1E3A8A),
                            ),
                          ),
                          selected: isSelected,
                          selectedColor: const Color(0xFF2563EB),
                          backgroundColor: const Color(0xFFEFF6FF),
                          onSelected: (_) {
                            setModalState(() {
                              priceCtrl.text = candLabel;
                            });
                          },
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),
                  ],

                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF0FDF4),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: const Color(0xFFBBF7D0)),
                    ),
                    child: Column(
                      children: [
                        TextField(
                          controller: nameCtrl,
                          decoration: InputDecoration(
                            labelText: 'Ürün Adı',
                            isDense: true,
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: priceCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          inputFormatters: [
                            FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
                          ],
                          onChanged: (_) => setModalState(() {}),
                          decoration: InputDecoration(
                            labelText: 'Etiket Tutarı (TL)',
                            hintText: 'Örn: 25 veya 24,90',
                            suffixText: 'TL',
                            isDense: true,
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(
                              child: Text(
                                isRoundedUp ? 'Kuruş Yuvarlama:' : 'Sepete Eklenecek Tutar:',
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF166534)),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: const Color(0xFFDCFCE7),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                '$currentRounded TL',
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, color: Color(0xFF15803D)),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
            actions: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF16A34A),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      elevation: 0,
                    ),
                    icon: const Icon(Icons.add_shopping_cart_rounded, size: 18),
                    label: const Text('Sepete Ekle & Topla ✅', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
                    onPressed: currentRaw > 0
                        ? () {
                            final finalName = nameCtrl.text.trim().isEmpty ? 'Market Ürünü' : nameCtrl.text.trim();
                            Navigator.pop(ctx);
                            setState(() {
                              _cartItems.add({
                                'name': finalName,
                                'rawPrice': currentRaw,
                                'roundedPrice': currentRounded,
                              });
                              if (!_isShoppingMode) {
                                _isShoppingMode = true;
                              }
                            });
                            final total = _cartItems.fold<int>(0, (sum, i) => sum + (i['roundedPrice'] as int));
                            if (total > _totalWalletBalance) {
                              final missing = total - _totalWalletBalance;
                              _speak('Para yetmedi! $finalName eklendi, sepet $total lira oldu ancak cüzdanında $_totalWalletBalance lira var. $missing lira eksik!');
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  backgroundColor: const Color(0xFFDC2626),
                                  content: Text('PARA YETMEDİ! ₺$missing Eksik (Sepet: ₺$total / Cüzdan: ₺$_totalWalletBalance) ❌'),
                                  duration: const Duration(seconds: 4),
                                ),
                              );
                            } else {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  backgroundColor: const Color(0xFF16A34A),
                                  content: Text('$finalName sepete eklendi! Toplam Harcama: $total TL 🛒'),
                                  duration: const Duration(seconds: 2),
                                ),
                              );
                            }
                          }
                        : null,
                  ),
              const SizedBox(height: 4),
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('İptal', style: TextStyle(color: Color(0xFF64748B), fontWeight: FontWeight.w600, fontSize: 13.5)),
              ),
            ],
          ),
        ],
      );
        },
      ),
    );
  }

  // ─── KASADA FİŞİ OKUTMA / GÖRSEL İŞLEME (OCR) ───
  void _showReceiptScanDialog() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.85),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        padding: const EdgeInsets.all(22),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Row(
                      children: [
                        Icon(Icons.document_scanner_rounded, color: Color(0xFF2563EB)),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Kasada Fişi Tara 🧾',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(ctx)),
                ],
              ),
              const SizedBox(height: 8),
              const Text(
                'Kasiyerin verdiği alışveriş fişini okutarak harcama tutarını görsel işleme ile doğrulayabilirsiniz:',
                style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 10),

              // 💡 Net Okuma İpuçları Kutusu
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFBFDBFE)),
                ),
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.lightbulb_rounded, color: Color(0xFF2563EB), size: 18),
                        SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'Kamera İle Net Okuma İpuçları:',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 12,
                              color: Color(0xFF1D4ED8),
                            ),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 6),
                    Text(
                      '• Fişi düz ve aydınlık bir zemine koyun.\n'
                      '• Kamerayı fişe tam paralel tutun, parlama olmasın.\n'
                      '• Özellikle en alttaki TOPLAM tutarını net kadraja alın.',
                      style: TextStyle(fontSize: 11.5, color: Color(0xFF334155), height: 1.3),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              ListTile(
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.camera_alt_rounded, color: Color(0xFF2563EB)),
                ),
                title: const Text('Kameradan Fiş Çek 📷', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Fişin fotoğrafını net şekilde çekin'),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE2E8F0))),
                onTap: () {
                  Navigator.pop(ctx);
                  _processReceiptFromImage(ImageSource.camera);
                },
              ),
              const SizedBox(height: 10),
              ListTile(
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0xFFF0FDF4), borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.photo_library_rounded, color: Color(0xFF16A34A)),
                ),
                title: const Text('Galeriden Fiş Seç 🖼️', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Daha önce çekilmiş fiş görselini yükleyin'),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE2E8F0))),
                onTap: () {
                  Navigator.pop(ctx);
                  _processReceiptFromImage(ImageSource.gallery);
                },
              ),
              const SizedBox(height: 10),
              ListTile(
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.receipt_long_rounded, color: Color(0xFFD97706)),
                ),
                title: const Text('Örnek Fiş ile Test Et 🧾', style: TextStyle(fontWeight: FontWeight.bold)),
                subtitle: const Text('Kamera olmadan hızlı fiş okuma simülasyonu'),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFFDE68A))),
                onTap: () {
                  Navigator.pop(ctx);
                  _simulateReceiptScan();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _processReceiptFromImage(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final photo = await picker.pickImage(
        source: source,
        maxWidth: 2400,
        maxHeight: 3600,
        imageQuality: 95,
      );
      if (photo == null) return;

      setState(() => _isScanningReceipt = true);

      // 2 geçişli (kontrast + kırmızı kanal + punto analizi) fiş & fiyat etiketi tanıma
      final scanResult = await OcrTranslationService().scanPriceTagOrReceipt(photo.path);
      final detectedTotal = scanResult.primaryPrice ?? _extractReceiptTotal(scanResult.rawText) ?? _totalRoundedBill.toDouble();

      setState(() {
        _isScanningReceipt = false;
        _scannedReceiptImage = photo.path;
        _scannedReceiptTotal = detectedTotal;
        _receiptCandidates = scanResult.candidates;
      });

      _recalculatePaymentPlan(CashLedgerScreen.roundCashPrice(detectedTotal));

      if (_isMoneyInsufficient) {
        _speak(
          'Paramız yetmiyor! Fiş tutarı ${detectedTotal.ceil()} Lira, ancak cüzdanında $_totalWalletBalance Lira var. $_missingMoneyAmount Lira eksik, paramız yetersiz!',
        );
      } else {
        _speak('Fiş başarıyla okundu. Fiş tutarı: ${detectedTotal.toStringAsFixed(2)} lira.');
      }
    } catch (_) {
      setState(() => _isScanningReceipt = false);
      _simulateReceiptScan();
    }
  }

  void _simulateReceiptScan() {
    setState(() {
      _scannedReceiptImage = null;
      _scannedReceiptTotal = _totalRoundedBill.toDouble();
    });
    _recalculatePaymentPlan(_totalRoundedBill);
    if (_isMoneyInsufficient) {
      _speak(
        'Paramız yetmiyor! Fiş tutarı $_totalRoundedBill Lira, ancak cüzdanında $_totalWalletBalance Lira var. $_missingMoneyAmount Lira eksik, paramız yetersiz!',
      );
    } else {
      _speak('Fiş başarıyla okundu. Fiş tutarı: $_totalRoundedBill lira.');
    }
  }

  /// Türk market fişlerinden (ŞOK, BİM, A101, Migros vb.) genel toplam tutarını hassas biçimde çıkarır.
  double? _extractReceiptTotal(String rawText) {
    if (rawText.trim().isEmpty) return null;

    final cleanedLines = rawText
        .split('\n')
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty && l != '---')
        .toList();
    if (cleanedLines.isEmpty) return null;

    // 1. AŞAMA: "TOPLAM" / "GENEL TOPLAM" / "ÖDENECEK" satırında doğrudan fiyat arama
    // Not: "TOPKDV" satırı KDV toplamıdır, genel toplam değildir; TOPKDV hariç tutulur!
    for (int i = cleanedLines.length - 1; i >= 0; i--) {
      final line = cleanedLines[i];
      final upper = _normalizeTurkishForOcr(line);

      // KDV toplamı satırını atla
      if (upper.contains('TOPKDV') || upper.contains('KDV TOPLAM') || upper.contains('TOP. KDV')) {
        continue;
      }

      final isTotalKeyword = upper.contains('TOPLAM') ||
          upper.contains('GENEL TOPLAM') ||
          upper.contains('T O P L A M') ||
          upper.contains('TOPL AM') ||
          upper.contains('TOP.TUTAR') ||
          upper.contains('ODENECEK') ||
          upper.contains('ÖDENECEK') ||
          upper.contains('TUTAR') ||
          upper.contains('TOTAL') ||
          upper.contains('NAKIT') ||
          upper.contains('NAKİT') ||
          upper.contains('KREDI') ||
          upper.contains('KREDİ');

      if (isTotalKeyword) {
        // Satırdaki fiyatı yakala
        final price = _findPriceInReceiptLine(line);
        if (price != null && price > 0) {
          return price;
        }

        // Eğer bu satırda fiyat yoksa (sütun ayrımı durumu), hemen altındaki 1-4 satıra bak
        for (int j = i + 1; j <= i + 4 && j < cleanedLines.length; j++) {
          final nextLine = cleanedLines[j];
          final nextUpper = _normalizeTurkishForOcr(nextLine);
          if (!nextUpper.contains('KDV') && !nextUpper.contains('TARİH') && !nextUpper.contains('SAAT')) {
            final nextPrice = _findPriceInReceiptLine(nextLine);
            if (nextPrice != null && nextPrice > 0) {
              return nextPrice;
            }
          }
        }
      }
    }

    // 2. AŞAMA: Çok satırlı Regex ile "TOPLAM ... *427,42" kalıbı
    final multiLineRegex = RegExp(
      r'(?:GENEL\s+TOPLAM|TOPLAM|T\s*O\s*P\s*L\s*A\s*M|ÖDENECEK|ODENECEK|TOTAL)[\s\S]{0,35}?[*xX+₺TLtl\s]*(\d{1,5}[\.,]\d{2})',
      caseSensitive: false,
    );
    final multiMatch = multiLineRegex.firstMatch(rawText);
    if (multiMatch != null) {
      final parsed = _parsePriceString(multiMatch.group(1));
      if (parsed != null && parsed > 0) return parsed;
    }

    // 3. AŞAMA: Fişin alt %40'ındaki sayılar arasında en mantıklı dip toplamı seç
    // Market fişlerinde en dipteki pozitif sayı genelde fiş toplamıdır.
    final allPricesWithIndices = <MapEntry<int, double>>[];
    for (int i = 0; i < cleanedLines.length; i++) {
      final line = cleanedLines[i];
      // İndirim satırlarını atla (örn: *149,00- veya -54,50)
      if (line.endsWith('-') || line.contains('-%') || line.contains('İNDİRİM') || line.contains('INDIRIM')) {
        continue;
      }
      final price = _findPriceInReceiptLine(line);
      if (price != null && price > 0) {
        allPricesWithIndices.add(MapEntry(i, price));
      }
    }

    if (allPricesWithIndices.isNotEmpty) {
      // Fişin son kısmındaki fiyatlara bak
      final thresholdIndex = (cleanedLines.length * 0.55).toInt();
      final bottomPrices = allPricesWithIndices.where((e) => e.key >= thresholdIndex).toList();

      if (bottomPrices.isNotEmpty) {
        return bottomPrices.last.value;
      }
      return allPricesWithIndices.last.value;
    }

    return null;
  }

  String _normalizeTurkishForOcr(String text) {
    return text
        .toUpperCase()
        .replaceAll('İ', 'I')
        .replaceAll('Ş', 'S')
        .replaceAll('Ğ', 'G')
        .replaceAll('Ü', 'U')
        .replaceAll('Ö', 'O')
        .replaceAll('Ç', 'C');
  }

  double? _findPriceInReceiptLine(String text) {
    // Eksi ile biten indirim satırlarını atla (örn: *149,00- veya -54,50)
    final trimmed = text.trim();
    if (trimmed.endsWith('-')) return null;

    // 1. Standart format: *427,42 veya 427.42 veya *46, 60
    final reg = RegExp(r'[*xX+₺TLtl~_\s]*(\d{1,5})\s*[\.,]\s*(\d{1,2})');
    final matches = reg.allMatches(text);
    if (matches.isNotEmpty) {
      final m = matches.last;
      return double.tryParse('${m.group(1)}.${m.group(2)}');
    }

    // 2. OCR gürültülü format: ~ TOPLAM *427 4; veya *104 50 (virgül boşluk olmuş, 2 yerine noktalı virgül ;)
    final noisyReg = RegExp(r'[*xX+₺TLtl~_\s]*(\d{1,5})\s+([0-9;]{1,2})');
    final noisyMatches = noisyReg.allMatches(text);
    if (noisyMatches.isNotEmpty) {
      final m = noisyMatches.last;
      final mainPart = m.group(1)!;
      String dec = m.group(2)!.replaceAll(';', '2');
      if (dec.length == 1) dec = '${dec}0';
      return double.tryParse('$mainPart.$dec');
    }

    // 3. Tamsayı formatı: *427 TL veya *427
    final intReg = RegExp(r'[*xX+₺TLtl~_\s]*(\d{1,5})');
    final intMatches = intReg.allMatches(text);
    if (intMatches.isNotEmpty) {
      return double.tryParse(intMatches.last.group(1)!);
    }

    return null;
  }

  double? _parsePriceString(String? str) {
    if (str == null || str.isEmpty) return null;
    final clean = str.replaceAll(',', '.');
    return double.tryParse(clean);
  }

  void _showEditReceiptTotalDialog() {
    final ctrl = TextEditingController(text: _scannedReceiptTotal?.toStringAsFixed(2) ?? _totalRoundedBill.toStringAsFixed(2));
    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setModalState) {
          final curVal = double.tryParse(ctrl.text.replaceAll(',', '.').trim()) ?? 0.0;
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            title: const Row(
              children: [
                Icon(Icons.edit_note_rounded, color: Color(0xFF2563EB), size: 24),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Fiş Tutarını Düzenle',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Fişteki Genel Toplam tutarını kontrol edin ve gerekirse düzeltin:',
                    style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 12),

                  // Fişte Okunan Alternatif Tutarlar (Tek Dokunuşla Seçme)
                  if (_receiptCandidates.isNotEmpty) ...[
                    const Text(
                      'Fişte Okunan Tutarlar (Tek Dokunuşla Seç):',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF64748B)),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: _receiptCandidates.take(6).map((cand) {
                        final isSelected = (cand - curVal).abs() < 0.01;
                        return InkWell(
                          onTap: () {
                            setModalState(() {
                              ctrl.text = cand.toStringAsFixed(2);
                            });
                          },
                          borderRadius: BorderRadius.circular(10),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: isSelected ? const Color(0xFF2563EB) : const Color(0xFFF1F5F9),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: isSelected ? const Color(0xFF1D4ED8) : const Color(0xFFCBD5E1),
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (isSelected) ...[
                                  const Icon(Icons.check, size: 13, color: Colors.white),
                                  const SizedBox(width: 4),
                                ],
                                Text(
                                  '₺${cand.toStringAsFixed(2)}',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.bold,
                                    color: isSelected ? Colors.white : const Color(0xFF1E293B),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),
                  ],

                  TextField(
                    controller: ctrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    autofocus: true,
                    decoration: InputDecoration(
                      labelText: 'Fiş Toplamı (TL)',
                      prefixText: '₺ ',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onChanged: (_) => setModalState(() {}),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('İptal'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF2563EB),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                onPressed: () {
                  final parsed = double.tryParse(ctrl.text.replaceAll(',', '.').trim());
                  if (parsed != null && parsed > 0) {
                    setState(() => _scannedReceiptTotal = parsed);
                    _recalculatePaymentPlan(CashLedgerScreen.roundCashPrice(parsed));
                    Navigator.pop(ctx);
                    if (_isMoneyInsufficient) {
                      _speak(
                        'Fiş tutarı güncellendi ancak paramız yetmiyor! Fiş ${parsed.ceil()} Lira, cüzdanda $_totalWalletBalance Lira var. $_missingMoneyAmount Lira eksik!',
                      );
                    } else {
                      _speak('Fiş tutarı ${parsed.toStringAsFixed(2)} lira olarak güncellendi.');
                    }
                  }
                },
                child: const Text('Kaydet & Onayla'),
              ),
            ],
          );
        },
      ),
    );
  }

  // ─── ÖDEME VE PARA ÜSTÜ ALMA AKIŞI ───
  void _onProceedToPayment() {
    if (_isMoneyInsufficient) {
      _speak(
        'Paramız yetmiyor! Fişi ödemek için $_missingMoneyAmount Lira daha gerekiyor. Cüzdanda yeterli para yok!',
      );
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          title: const Row(
            children: [
              Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 30),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Paramız Yetmiyor! ❌',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: Color(0xFFDC2626)),
                ),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Bu fişi ödemek için cüzdanındaki para yeterli değil. Lütfen cüzdanına para ekle veya sepetini kontrol et.',
                style: TextStyle(fontSize: 14, color: Color(0xFF334155)),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFFCA5A5)),
                ),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Cüzdandaki Para:', style: TextStyle(fontWeight: FontWeight.w600, color: Color(0xFF64748B))),
                        Text('₺$_totalWalletBalance', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF16A34A))),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Ödenecek Tutar:', style: TextStyle(fontWeight: FontWeight.w600, color: Color(0xFF64748B))),
                        Text('₺$_effectiveBillAmount', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFFDC2626))),
                      ],
                    ),
                    const Divider(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Eksik Tutar:', style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFFDC2626))),
                        Text(
                          '₺$_missingMoneyAmount Yok ❌',
                          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: Color(0xFFDC2626)),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          actions: [
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Anladım, Paramız Yetmiyor'),
            ),
          ],
        ),
      );
      return;
    }

    if (_changeDue > 0) {
      _showChangeDueReceivedDialog();
    } else {
      _finalizePayment(receivedNotes: {});
    }
  }

  void _showChangeDueReceivedDialog() {
    // Para üstü banknotlarını varsayılan en uygun dağılımla hesapla
    final Map<int, int> tempReceived = {
      200: 0,
      100: 0,
      50: 0,
      20: 0,
      10: 0,
      5: 0,
      1: 0,
    };

    int remainingChange = _changeDue;
    for (int val in [200, 100, 50, 20, 10, 5, 1]) {
      if (remainingChange >= val) {
        int count = remainingChange ~/ val;
        tempReceived[val] = count;
        remainingChange -= count * val;
      }
    }

    _speak('Kasiyerden $_changeDue lira para üstü almalısın. Aldığın paraları cüzdanına eklemek için işaretle.');

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setModalState) {
          int currentSum = 0;
          tempReceived.forEach((v, c) => currentSum += v * c);

          return Container(
            constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.85),
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Row(
                        children: [
                          Icon(Icons.payments_rounded, color: Color(0xFF16A34A), size: 26),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Para Üstü Aldın mı? 💵',
                              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(ctx)),
                  ],
                ),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDF4),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFBBF7D0)),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Beklenen Para Üstü:', style: TextStyle(fontSize: 12, color: Color(0xFF166534))),
                          Text('₺$_changeDue', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: Color(0xFF16A34A))),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFF16A34A)),
                        ),
                        child: Text(
                          'Seçilen: ₺$currentSum',
                          style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF16A34A), fontSize: 14),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Kasiyerin verdiği yeni kâğıt ve madeni paraları işaretle:',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF475569)),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: ListView.builder(
                    itemCount: _denominations.length,
                    itemBuilder: (context, index) {
                      final item = _denominations[index];
                      final val = item['val'] as int;
                      final name = item['name'] as String;
                      final isCoin = item['isCoin'] as bool;
                      final imagePath = item['image'] as String;
                      final count = tempReceived[val] ?? 0;

                      return Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(isCoin ? 20 : 6),
                                    child: SizedBox(
                                      width: isCoin ? 38 : 60,
                                      height: 38,
                                      child: _buildDenominationImage(imagePath),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.remove_circle_outline_rounded, color: Color(0xFFEF4444), size: 24),
                              onPressed: count > 0 ? () => setModalState(() => tempReceived[val] = count - 1) : null,
                            ),
                            Text('$count', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                            IconButton(
                              icon: const Icon(Icons.add_circle_rounded, color: Color(0xFF16A34A), size: 24),
                              onPressed: () => setModalState(() => tempReceived[val] = count + 1),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF16A34A),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    icon: const Icon(Icons.check_circle_rounded),
                    label: const Text('Cüzdanıma Ekle & Tamamla ✅', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                    onPressed: () {
                      Navigator.pop(ctx);
                      _finalizePayment(receivedNotes: tempReceived);
                    },
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  void _finalizePayment({required Map<int, int> receivedNotes}) async {
    // Tamamlanan alışveriş bilgilerini temizlemeden önce yakala
    final now = DateTime.now();
    final dateStr =
        '${now.day.toString().padLeft(2, '0')}.${now.month.toString().padLeft(2, '0')}.${now.year}';
    final timeStr =
        '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final purchasedItems = _cartItems
        .map((e) => {
              'name': (e['name'] ?? 'Ürün').toString(),
              'rawPrice': e['rawPrice'] ?? 0,
              'roundedPrice': e['roundedPrice'] ?? 0,
            })
        .toList();
    final billAmount = _effectiveBillAmount;
    final paidAmount = _totalGivenMoney;

    int actualReceivedChange = 0;
    if (receivedNotes.isNotEmpty) {
      receivedNotes.forEach((val, count) => actualReceivedChange += val * count);
    } else if (_changeDue > 0) {
      actualReceivedChange = _changeDue;
    }

    // Verilen paraları cüzdandan düş
    _suggestedPaymentNotes.forEach((val, count) {
      _walletCounts[val] = ((_walletCounts[val] ?? 0) - count).clamp(0, 99);
    });

    // Alınan yeni paraları cüzdana ekle
    if (receivedNotes.isNotEmpty) {
      receivedNotes.forEach((val, count) {
        _walletCounts[val] = ((_walletCounts[val] ?? 0) + count).clamp(0, 99);
      });
    } else if (_changeDue > 0) {
      int tempChange = _changeDue;
      for (int val in [200, 100, 50, 20, 10, 5, 1]) {
        if (tempChange >= val) {
          int count = tempChange ~/ val;
          _walletCounts[val] = (_walletCounts[val] ?? 0) + count;
          tempChange -= count * val;
        }
      }
    }

    // Yapılan alışverişi geçmiş listesine kaydet
    final historyRecord = {
      'id': 'cash_${now.millisecondsSinceEpoch}',
      'date': dateStr,
      'time': timeStr,
      'totalBill': billAmount,
      'givenMoney': paidAmount,
      'changeDue': actualReceivedChange,
      'remainingBalance': _totalWalletBalance,
      'items': purchasedItems,
    };

    _shoppingHistory.insert(0, historyRecord);
    if (_shoppingHistory.length > 50) {
      _shoppingHistory.removeRange(50, _shoppingHistory.length);
    }

    await _saveWalletData();
    await _saveShoppingHistory();

    setState(() {
      _isShoppingMode = false;
      _showPaymentGuidance = false;
      _cartItems.clear();
      _scannedReceiptImage = null;
      _scannedReceiptTotal = null;
      _isScanningReceipt = false;
    });

    _inactivityHelp.stop();

    _speak('Ödeme tamamlandı! Para üstü cüzdana eklendi. Güncel cüzdan bakiyeniz $_totalWalletBalance Lira. Fişini eve götürmeyi sakın unutma.');

    // Fiş Uyarısı ve Son Toplam Bakiye Diyaloğu
    if (mounted) {
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          title: const Row(
            children: [
              Icon(Icons.receipt_long_rounded, color: Color(0xFFF59E0B), size: 30),
              SizedBox(width: 10),
              Expanded(
                child: Text('Fişini Almayı Unutma! 🧾', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF3C7),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: const Text(
                  'Kasadan ayrıldığında alışveriş fişini mutlaka alıp eve götür! 🧾🏠',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF92400E)),
                ),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDF4),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFBBF7D0)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text('Son Cüzdan Bakiyesi:', style: TextStyle(fontSize: 13, color: Color(0xFF166534), fontWeight: FontWeight.w600)),
                    ),
                    Text('₺$_totalWalletBalance', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: Color(0xFF16A34A))),
                  ],
                ),
              ),
            ],
          ),
          actions: [
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF16A34A),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Tamam, Fişimi Aldım ✅'),
            ),
          ],
        ),
      );
    }
  }

  @override
  void dispose() {
    _inactivityHelp.stop();
    _tts.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      resizeToAvoidBottomInset: false,
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded, color: AppColors.textPrimary),
          onPressed: () {
            if (_isShoppingMode) {
              setState(() => _isShoppingMode = false);
            } else {
              Navigator.pop(context);
            }
          },
        ),
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.account_balance_wallet_rounded, color: Color(0xFF16A34A)),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                _isShoppingMode ? 'Alışveriş Modu 🛒' : 'Nakit Para Defterim',
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold, fontSize: 17),
              ),
            ),
          ],
        ),
        actions: const [
          ModuleGuideInfoButton(moduleKey: 'cash_ledger'),
        ],
      ),
      body: _isShoppingMode ? _buildShoppingModeView() : _buildWalletCounterView(),
      bottomNavigationBar: _isShoppingMode && !_showPaymentGuidance && _cartItems.isNotEmpty
          ? _buildShoppingBottomBar()
          : null,
    );
  }

  /// 1. Görünüm: Cüzdan Sayım ve Bakiye Kartları
  Widget _buildWalletCounterView() {
    return Column(
      children: [
        // Bakiye ve Hatırlatma Kartı
        Container(
          width: double.infinity,
          margin: const EdgeInsets.all(16),
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF16A34A), Color(0xFF15803D)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(24),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF16A34A).withValues(alpha: 0.35),
                blurRadius: 12,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          child: Column(
            children: [
              const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.wb_sunny_rounded, color: Colors.yellow, size: 20),
                  SizedBox(width: 6),
                  Text(
                    'SABAH CÜZDAN KONTROLÜ',
                    style: TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.bold, letterSpacing: 0.8),
                  ),
                ],
              ),
              if (_currentWeekLabel.isNotEmpty) ...[
                const SizedBox(height: 4),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                  decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(8)),
                  child: Text(
                    '📅 $_currentWeekLabel',
                    style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
              const SizedBox(height: 8),
              Text(
                '₺ $_totalWalletBalance',
                style: const TextStyle(fontSize: 38, fontWeight: FontWeight.w900, color: Colors.white),
              ),
              const SizedBox(height: 4),
              const Text(
                'Cüzdanındaki Toplam Nakit Para',
                style: TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w500),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: const Color(0xFF16A34A),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: const Icon(Icons.shopping_bag_rounded),
                  label: const Text('Alışverişi Başlat 🛒', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                  onPressed: _startShopping,
                ),
              ),
            ],
          ),
        ),

        // Sabah Cüzdan Yönergesi Bildirim Bandı
        if (_showMorningBanner)
          Container(
            margin: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFFEF3C7),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFFDE68A)),
            ),
            child: Row(
              children: [
                const Icon(Icons.wb_sunny_rounded, color: Color(0xFFD97706), size: 24),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'Cüzdanında ne kadar paran var hadi bakalım, paralarını say ve cüzdanını güncelle.',
                    style: TextStyle(color: Color(0xFF92400E), fontWeight: FontWeight.bold, fontSize: 12.5),
                  ),
                ),
                TextButton(
                  style: TextButton.styleFrom(
                    backgroundColor: const Color(0xFFD97706),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  onPressed: () => setState(() => _showMorningBanner = false),
                  child: const Text('Anladım', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                ),
              ],
            ),
          ),

        const Padding(
          padding: EdgeInsets.symmetric(horizontal: 20, vertical: 4),
          child: Row(
            children: [
              Icon(Icons.touch_app_rounded, size: 18, color: Color(0xFF64748B)),
              SizedBox(width: 6),
              Flexible(
                child: Text(
                  'Cüzdanındaki paraların adetlerini işaretle:',
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5, color: Color(0xFF475569)),
                ),
              ),
            ],
          ),
        ),

        // Kağıt ve Madeni Para Listesi (2 Eşit Sütun + Büyük Görselli Kartlar)
        Expanded(
          child: Builder(
            builder: (context) {
              final banknotes = _denominations.where((d) => !(d['isCoin'] as bool)).toList();
              final coins = _denominations.where((d) => d['isCoin'] as bool).toList();
              final half = (banknotes.length + 1) ~/ 2;
              final leftNotes = banknotes.sublist(0, half);
              final rightNotes = banknotes.sublist(half);

              return SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 24),
                child: Column(
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Sol Sütun: 200 TL, 100 TL, 50 TL
                        Expanded(
                          child: Column(
                            children: leftNotes
                                .map((item) => _buildDenominationGridCard(item))
                                .toList(),
                          ),
                        ),
                        const SizedBox(width: 12),
                        // Sağ Sütun: 20 TL, 10 TL, 5 TL
                        Expanded(
                          child: Column(
                            children: rightNotes
                                .map((item) => _buildDenominationGridCard(item))
                                .toList(),
                          ),
                        ),
                      ],
                    ),
                    // Madeni Para (1 TL) - Altta Ortalı ve Büyük
                    if (coins.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      ...coins.map((coin) => _buildCoinWideCard(coin)),
                    ],

                    // Yapılan Nakit Alışverişler Geçmişi
                    const SizedBox(height: 10),
                    _buildShoppingHistorySection(),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  /// Nakit Cüzdan Ana Ekranında Yapılan Alışverişler Geçmişi Bölümü
  Widget _buildShoppingHistorySection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
          child: Row(
            children: [
              const Icon(Icons.receipt_long_rounded, size: 20, color: Color(0xFF16A34A)),
              const SizedBox(width: 8),
              const Expanded(
                child: Text(
                  'Yapılan Alışverişler',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                    color: Color(0xFF0F172A),
                  ),
                ),
              ),
              if (_shoppingHistory.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFFDCFCE7),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '${_shoppingHistory.length} Alışveriş',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF166534),
                    ),
                  ),
                ),
            ],
          ),
        ),
        if (_shoppingHistory.isEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: const Row(
              children: [
                Icon(Icons.shopping_bag_outlined, color: Color(0xFF94A3B8), size: 24),
                SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Henüz tamamlanmış nakit alışveriş yok. Alışveriş yaptığında burada listelenecek.',
                    style: TextStyle(fontSize: 13, color: Color(0xFF64748B), fontWeight: FontWeight.w500),
                  ),
                ),
              ],
            ),
          )
        else
          ..._shoppingHistory.asMap().entries.map((entry) {
            final idx = entry.key;
            final record = entry.value;
            final date = (record['date'] ?? '').toString();
            final time = (record['time'] ?? '').toString();
            final totalBill = (record['totalBill'] as num?)?.toInt() ?? 0;
            final changeDue = (record['changeDue'] as num?)?.toInt() ?? 0;
            final items = (record['items'] as List? ?? const [])
                .whereType<Map>()
                .map((m) => Map<String, dynamic>.from(m))
                .toList();

            return Card(
              margin: const EdgeInsets.only(bottom: 10),
              color: Colors.white,
              elevation: 1,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(18),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF0FDF4),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(Icons.shopping_bag_rounded, color: Color(0xFF16A34A), size: 20),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '$date  •  $time',
                                style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 13.5,
                                  color: Color(0xFF1E293B),
                                ),
                              ),
                              Text(
                                '${items.length} ürün${changeDue > 0 ? ' • Para üstü: ₺$changeDue' : ''}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          '-₺$totalBill',
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 18,
                            color: Color(0xFFDC2626),
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFF94A3B8), size: 20),
                          tooltip: 'Kaydı Sil',
                          padding: const EdgeInsets.only(left: 6),
                          constraints: const BoxConstraints(),
                          onPressed: () async {
                            setState(() {
                              _shoppingHistory.removeAt(idx);
                            });
                            await _saveShoppingHistory();
                          },
                        ),
                      ],
                    ),
                    if (items.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: items.map((it) {
                          final itName = (it['name'] ?? 'Ürün').toString();
                          final itPrice = (it['roundedPrice'] ?? it['rawPrice'] ?? 0);
                          return Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Text(
                              '$itName ($itPrice TL)',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF334155),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ],
                  ],
                ),
              ),
            );
          }),
      ],
    );
  }

  /// Büyük görselli banknot kartı (2 sütunlu ızgara için)
  Widget _buildDenominationGridCard(Map<String, dynamic> item) {
    final val = item['val'] as int;
    final name = item['name'] as String;
    final imagePath = item['image'] as String;
    final color = item['color'] as Color;
    final count = _walletCounts[val] ?? 0;

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: count > 0 ? color.withValues(alpha: 0.05) : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: count > 0
            ? BorderSide(color: color.withValues(alpha: 0.6), width: 2)
            : const BorderSide(color: Color(0xFFE2E8F0), width: 1),
      ),
      elevation: count > 0 ? 2.5 : 1,
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 10, 10, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Büyük ve Net Banknot Görseli (Kesilmeden tam görünüm)
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: color.withValues(alpha: 0.35), width: 1.5),
                boxShadow: [
                  BoxShadow(
                    color: color.withValues(alpha: 0.14),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(10.5),
                child: AspectRatio(
                  aspectRatio: 1.92,
                  child: _buildDenominationImage(imagePath, fit: BoxFit.contain),
                ),
              ),
            ),
            const SizedBox(height: 8),
            // Banknot Adı ve Alt Etiket
            Column(
              children: [
                Text(
                  name,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: color),
                ),
                Text(
                  item['sub']?.toString() ?? 'Banknot',
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B), fontWeight: FontWeight.w600),
                ),
              ],
            ),
            const SizedBox(height: 4),
            // Artır / Azalt Kontrolleri
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  IconButton(
                    icon: const Icon(Icons.remove_circle_outline_rounded, color: Color(0xFFEF4444), size: 30),
                    padding: const EdgeInsets.all(4),
                    constraints: const BoxConstraints(),
                    onPressed: count > 0 ? () => _updateCount(val, -1) : null,
                  ),
                  Container(
                    constraints: const BoxConstraints(minWidth: 38),
                    alignment: Alignment.center,
                    child: Text(
                      '$count',
                      style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 20, color: Color(0xFF1E293B)),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.add_circle_rounded, color: Color(0xFF16A34A), size: 30),
                    padding: const EdgeInsets.all(4),
                    constraints: const BoxConstraints(),
                    onPressed: () => _updateCount(val, 1),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Altta ortalı büyük 1 TL madeni para kartı
  Widget _buildCoinWideCard(Map<String, dynamic> item) {
    final val = item['val'] as int;
    final name = item['name'] as String;
    final imagePath = item['image'] as String;
    final color = item['color'] as Color;
    final count = _walletCounts[val] ?? 0;

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: count > 0 ? color.withValues(alpha: 0.06) : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: count > 0
            ? BorderSide(color: color.withValues(alpha: 0.6), width: 2)
            : const BorderSide(color: Color(0xFFE2E8F0), width: 1),
      ),
      elevation: count > 0 ? 2.5 : 1,
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 82,
              height: 82,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white,
                border: Border.all(color: color.withValues(alpha: 0.45), width: 2),
                boxShadow: [
                  BoxShadow(
                    color: color.withValues(alpha: 0.16),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: ClipOval(
                child: _buildDenominationImage(imagePath, fit: BoxFit.cover),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 20, color: color)),
                  Text(
                    item['sub']?.toString() ?? 'Madeni Para',
                    style: const TextStyle(fontSize: 13, color: Color(0xFF64748B), fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  icon: const Icon(Icons.remove_circle_outline_rounded, color: Color(0xFFEF4444), size: 32),
                  onPressed: count > 0 ? () => _updateCount(val, -1) : null,
                ),
                Container(
                  constraints: const BoxConstraints(minWidth: 36),
                  alignment: Alignment.center,
                  child: Text(
                    '$count',
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 21, color: Color(0xFF1E293B)),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.add_circle_rounded, color: Color(0xFF16A34A), size: 32),
                  onPressed: () => _updateCount(val, 1),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  /// 2. Görünüm: "Alışverişi Başlat" ve Ödeme Rehberi
  Widget _buildShoppingModeView() {
    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Alışveriş Başlık Özeti
          Container(
            padding: const EdgeInsets.all(16),
            color: Colors.white,
            child: Column(
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(12)),
                      child: const Icon(Icons.shopping_cart_rounded, color: Color(0xFF2563EB), size: 24),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Aktif Alışveriş Sepeti', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                          Text('${_cartItems.length} Ürün eklendi (Kuruş varsa üst TL\'ye yuvarlanır)', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                        ],
                      ),
                    ),
                  ],
                ),
                if (!_showPaymentGuidance) ...[
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF2563EB),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          icon: const Icon(Icons.camera_alt_rounded, size: 20),
                          label: const Text('Fotoğrafı Tara 📸', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                          onPressed: _showPriceTagScanDialog,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF16A34A),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          icon: const Icon(Icons.add_rounded, size: 20),
                          label: const Text('Elle Ekle', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                          onPressed: _showAddProductModal,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),

          // Sepetteki Ürünler Listesi veya Ödeme Rehberi
          if (_showPaymentGuidance)
            _buildPaymentResultCard()
          else if (_cartItems.isNotEmpty) ...[
            // 🛑 ALIŞVERİŞ YAPARKEN PARA YETMİYORSA / YETİYORSA BİLGİ KARTI
            if (_isCartMoneyInsufficient)
              Container(
                margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFEF4444), width: 2),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFFEF4444).withValues(alpha: 0.12),
                      blurRadius: 10,
                      offset: const Offset(0, 3),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFDC2626),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(Icons.warning_amber_rounded, color: Colors.white, size: 24),
                        ),
                        const SizedBox(width: 10),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'PARA YETMEDİ! ❌',
                                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: Color(0xFFB91C1C)),
                              ),
                              Text(
                                'Sepetteki tutar cüzdandaki nakit paradan fazla!',
                                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFFDC2626)),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Cüzdan: ₺$_totalWalletBalance',
                              style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF475569), fontSize: 11.5),
                            ),
                          ),
                          Expanded(
                            child: Text(
                              'Sepet: ₺$_currentCartTotal',
                              style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFFB91C1C), fontSize: 11.5),
                              textAlign: TextAlign.center,
                            ),
                          ),
                          Expanded(
                            child: Text(
                              '₺$_cartMissingMoneyAmount Eksik (YOK)',
                              style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFDC2626), fontSize: 11.5),
                              textAlign: TextAlign.end,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              )
            else
              Container(
                margin: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDF4),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFF86EFAC)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.check_circle_rounded, color: Color(0xFF16A34A), size: 18),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        'Cüzdan: ₺$_totalWalletBalance  |  Sepet: ₺$_currentCartTotal  |  Kalan: ₺${_totalWalletBalance - _currentCartTotal}',
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Color(0xFF166534)),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
            ListView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              itemCount: _cartItems.length,
              itemBuilder: (context, idx) {
                final item = _cartItems[idx];
                return Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: const Color(0xFFEFF6FF),
                      child: Text('${idx + 1}', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF2563EB))),
                    ),
                    title: Text(item['name'] as String, style: const TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Builder(
                      builder: (_) {
                        final rawNum = (item['rawPrice'] as num?)?.toDouble() ?? 0.0;
                        final roundedInt = (item['roundedPrice'] as int?) ?? 0;
                        if ((rawNum - roundedInt).abs() < 0.005) {
                          return Text('Tutar: $roundedInt TL');
                        }
                        return Text('Etiket: ${CashLedgerScreen.formatPriceTr(rawNum)} TL ➔ Yuvarlanan: $roundedInt TL');
                      },
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFFEF4444)),
                      onPressed: () {
                        setState(() => _cartItems.removeAt(idx));
                      },
                    ),
                  ),
                );
              },
            ),
          ] else if (_cartItems.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 24, vertical: 36),
              child: Center(
                child: Text(
                  'Sepetin henüz boş. Yukarıdan fotoğraf tarayarak veya elle ürün ekleyebilirsin.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Color(0xFF64748B), fontSize: 13.5, fontWeight: FontWeight.w500),
                ),
              ),
            )

        ],
      ),
    );
  }

  /// Alışveriş Modu Alt Çubuğu (Scaffold bottomNavigationBar)
  Widget _buildShoppingBottomBar() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 10,
            offset: const Offset(0, -3),
          ),
        ],
      ),
      child: SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_isCartMoneyInsufficient) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFFCA5A5)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.cancel_rounded, color: Color(0xFFDC2626), size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'PARA YETMEDİ! ₺$_cartMissingMoneyAmount TL eksik.',
                        style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFB91C1C), fontSize: 13),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF2563EB),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                icon: const Icon(Icons.camera_alt_rounded),
                label: const Text('+ Kamera ile Yeni Ürün Tara 📸', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                onPressed: _showPriceTagScanDialog,
              ),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: _isCartMoneyInsufficient ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                icon: Icon(_isCartMoneyInsufficient ? Icons.warning_amber_rounded : Icons.point_of_sale_rounded, size: 24),
                label: const Text('Alışverişi Bitir & Ödemeye Geç ➔', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                onPressed: _finishShopping,
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Ödeme Detayı & Banknot Göstergesi
  Widget _buildPaymentResultCard() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: _isMoneyInsufficient
                    ? const Color(0xFFEF4444).withValues(alpha: 0.6)
                    : const Color(0xFF16A34A).withValues(alpha: 0.4),
                width: 2,
              ),
            ),
            child: Column(
              children: [
                if (_isMoneyInsufficient) ...[
                  // 🛑 PARAMIZ YETMİYOR UYARI BANNERI
                  Container(
                    margin: const EdgeInsets.only(bottom: 16),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: const Color(0xFFFCA5A5), width: 1.5),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: const Color(0xFFDC2626),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(Icons.warning_rounded, color: Colors.white, size: 22),
                            ),
                            const SizedBox(width: 10),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'PARAMIZ YETMİYOR! ❌',
                                    style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: Color(0xFFB91C1C)),
                                  ),
                                  Text(
                                    'Cüzdandaki nakit para bu fişe yetmiyor!',
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFDC2626)),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Cüzdanda: ₺$_totalWalletBalance', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                            Text('Fiş: ₺$_effectiveBillAmount', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFFB91C1C))),
                            Text('Eksik: ₺$_missingMoneyAmount TL', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: Color(0xFFDC2626))),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],

                Text(
                  _scannedReceiptTotal != null ? 'FİŞE GÖRE ÖDENECEK TUTAR' : 'HESAPLANAN TOPLAM TUTAR',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: _isMoneyInsufficient ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '₺ $_effectiveBillAmount',
                  style: TextStyle(
                    fontSize: 36,
                    fontWeight: FontWeight.w900,
                    color: _isMoneyInsufficient ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: _isMoneyInsufficient ? const Color(0xFFFEF2F2) : const Color(0xFFF0FDF4),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _isMoneyInsufficient ? Icons.cancel_rounded : Icons.check_circle_rounded,
                        color: _isMoneyInsufficient ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                        size: 22,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _isMoneyInsufficient
                              ? 'Paramız yetmiyor! Fişi ödemek için ₺$_missingMoneyAmount TL eksik.'
                              : 'Cüzdanındaki bu paraları vermelisin:',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                            color: _isMoneyInsufficient ? const Color(0xFFB91C1C) : const Color(0xFF166534),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),

                // Verilecek Paraların Görselleri
                if (_suggestedPaymentNotes.isEmpty)
                  const Text('Cüzdanındaki nakit para toplamı yetersiz kalabilir.', style: TextStyle(color: Colors.red))
                else
                  ..._suggestedPaymentNotes.entries.map((entry) {
                    final val = entry.key;
                    final count = entry.value;
                    final noteData = _denominations.firstWhere((d) => d['val'] == val);

                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(noteData['isCoin'] ? 24 : 8),
                            child: SizedBox(
                              width: noteData['isCoin'] ? 48 : 80,
                              height: 48,
                              child: _buildDenominationImage(noteData['image'] as String),
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Text(
                              '$count Adet $val TL ver',
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF1E293B)),
                            ),
                          ),
                          Text('${val * count} TL', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF16A34A))),
                        ],
                      ),
                    );
                  }),

                const Divider(height: 24),

                // Para Üstü Hesabı
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text('Kasiyere Verilen Tutar:', style: TextStyle(fontSize: 14, color: Color(0xFF64748B))),
                    ),
                    Text('₺ $_totalGivenMoney', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text('Alınacak Para Üstü:', style: TextStyle(fontSize: 14, color: Color(0xFF16A34A), fontWeight: FontWeight.bold)),
                    ),
                    Text('₺ $_changeDue', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Color(0xFF16A34A))),
                  ],
                ),
              ],
            ),
          ),
          // ─── KASADA FİŞİ TARA / OKUT (GÖRSEL İŞLEME - OCR) ───
          Container(
            width: double.infinity,
            margin: const EdgeInsets.symmetric(vertical: 14),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: const Color(0xFFEFF6FF),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFF3B82F6).withValues(alpha: 0.4), width: 1.5),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: const Color(0xFF2563EB),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.document_scanner_rounded, color: Colors.white, size: 22),
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Kasada Fişi Tara (Görsel İşleme) 📸',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF1E3A8A)),
                          ),
                          Text(
                            'Kasiyerin verdiği fişi kameraya okut',
                            style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (_isScanningReceipt)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(12),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)),
                          SizedBox(width: 12),
                          Text('Fiş okunuyor ve tutar taranıyor...', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF2563EB))),
                        ],
                      ),
                    ),
                  )
                else if (_scannedReceiptTotal != null)
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFBFDBFE)),
                    ),
                    child: Row(
                      children: [
                        if (!kIsWeb && _scannedReceiptImage != null && File(_scannedReceiptImage!).existsSync())
                          ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: Image.file(
                              File(_scannedReceiptImage!),
                              width: 44,
                              height: 44,
                              fit: BoxFit.cover,
                            ),
                          )
                        else
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(8)),
                            child: const Icon(Icons.receipt_long_rounded, color: Color(0xFF2563EB), size: 28),
                          ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Fiş Başarıyla Okundu ✅', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF16A34A))),
                              Text(
                                'Okunan Fiş Tutarı: ₺${_scannedReceiptTotal!.toStringAsFixed(2)}',
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: Color(0xFF1E293B)),
                              ),
                            ],
                          ),
                        ),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              icon: const Icon(Icons.edit_rounded, color: Color(0xFF16A34A)),
                              tooltip: 'Tutarı Düzenle',
                              onPressed: _showEditReceiptTotalDialog,
                            ),
                            IconButton(
                              icon: const Icon(Icons.refresh_rounded, color: Color(0xFF2563EB)),
                              tooltip: 'Yeniden Tara',
                              onPressed: _showReceiptScanDialog,
                            ),
                          ],
                        ),
                      ],
                    ),
                  )
                else
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF2563EB),
                        side: const BorderSide(color: Color(0xFF2563EB), width: 1.5),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: const Icon(Icons.camera_alt_rounded),
                      label: const Text('Fişi Okut (Kamera / Galeri)'),
                      onPressed: _showReceiptScanDialog,
                    ),
                  ),
              ],
            ),
          ),

          // Fiş Hatırlatma Kutusu
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: const Color(0xFFFEF3C7),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: const Color(0xFFFDE68A)),
            ),
            child: const Row(
              children: [
                Icon(Icons.receipt_rounded, color: Color(0xFFD97706), size: 28),
                SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Kasadan ayrıldığında alışveriş fişini eve götürmeyi unutma! 🧾',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF92400E)),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),

          // Ödemeyi Onayla & Cüzdanı Güncelle Butonu
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: _isMoneyInsufficient ? const Color(0xFFDC2626) : const Color(0xFF16A34A),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
              icon: Icon(_isMoneyInsufficient ? Icons.warning_rounded : Icons.check_circle_rounded, size: 24),
              label: Text(
                _isMoneyInsufficient
                    ? 'Paramız Yetmiyor (₺$_missingMoneyAmount Eksik) ❌'
                    : 'Ödemeyi Yaptım & Cüzdanı Güncelle ✅',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
              ),
              onPressed: _onProceedToPayment,
            ),
          ),
        ],
      ),
    );
  }
}
