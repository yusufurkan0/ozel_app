import 'package:flutter/material.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/calendar_activity.dart';
import '../../models/free_time_plan.dart';
import '../../services/free_time_activity_info_service.dart';
import '../../services/inactivity_help_service.dart';
import '../../services/routine_calendar_service.dart';
import '../../services/voice_dictation_service.dart';
import '../../theme/app_theme.dart';
import '../../widgets/module_guide_dialog.dart';
import 'calendar_screen.dart';

class FreeTimePlannerScreen extends StatefulWidget {
  const FreeTimePlannerScreen({super.key});

  @override
  State<FreeTimePlannerScreen> createState() => _FreeTimePlannerScreenState();
}

class _FreeTimePlannerScreenState extends State<FreeTimePlannerScreen> {
  final FlutterTts _tts = FlutterTts();
  late InactivityHelpService _inactivityHelp;

  bool _isLoading = true;
  List<Map<String, dynamic>> _calendarSzActivities = [];
  List<FreeTimePlan> _savedPlans = [];

  // Aktif planlama durumu
  bool _isWizardActive = false;
  int _currentStep = 0; // 0..12 (1..13. soru)
  String _selectedActivityTitle = '';
  String _selectedActivityEmoji = '🎉';
  String _selectedDayTitle = '';
  final Map<int, String> _currentAnswers = {};
  bool _isListeningVoice = false; // Sesle yazdırma durumu

  // 13 Adımlık Özet Liste Görünümü
  FreeTimePlan? _showingSummaryPlan;

  // Kitapçık okuma modu (13 sayfalık adım adım rehber)
  FreeTimePlan? _activeBookletPlan;
  int _bookletPageIndex = 0;

  @override
  void initState() {
    super.initState();
    _initTts();
    _inactivityHelp = InactivityHelpService();
    _loadInitialData();
    ModuleGuideHelper.showOnScreenOpen(context, 'free_time');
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

  Future<void> _loadInitialData() async {
    setState(() => _isLoading = true);
    final monday = RoutineCalendarService.getMondayOfWeek(DateTime.now());
    final calSz = await RoutineCalendarService.getFreeTimeActivitiesForWeek(monday);
    final plans = await FreeTimePlan.loadSavedPlans();

    if (mounted) {
      setState(() {
        _calendarSzActivities = calSz;
        _savedPlans = plans;
        _isLoading = false;
      });
    }
  }

  void _startPlanning({required String title, required String emoji, required String dayTitle}) {
    setState(() {
      _selectedActivityTitle = title;
      _selectedActivityEmoji = emoji;
      _selectedDayTitle = dayTitle;
      _currentAnswers.clear();

      // 1. Soru: "Nereye gideceğim?" için seçilen etkinliğin mekan adını veya kendisini varsayılan yap
      _currentAnswers[1] = title.contains('Sinema')
          ? 'Yakındaki Sinema Salonu 🎬'
          : (title.contains('Müze')
              ? 'Kültür Merkezi / Müze 🏛️'
              : (title.contains('Kafe')
                  ? 'Merkezdeki Kafe ☕'
                  : (title.contains('Park')
                      ? 'Şehir Parkı / Doğa Alanı 🌳'
                      : title)));

      // 3. Soru: "Haftalık programımda serbest zamanlarım ne zaman?" için takvimden seçilen günü yerleştir
      if (dayTitle.isNotEmpty) {
        _currentAnswers[3] = dayTitle;
      }

      _currentStep = 1; // 2. sorudan devam et ("2. Neden gideceğim?")
      _isWizardActive = true;
      _activeBookletPlan = null;
      _showingSummaryPlan = null;
    });

    _inactivityHelp.start(context);
  }

  void _speakStep() {
    if (_currentStep < FreeTimePlan.questions.length) {
      final q = FreeTimePlan.questions[_currentStep]['question'] as String;
      _speak(q);
    }
  }

  void _answerCurrentQuestion(String answer) {
    _inactivityHelp.reset(context);
    setState(() {
      _currentAnswers[_currentStep + 1] = answer;
    });

    if (_currentStep < FreeTimePlan.questions.length - 1) {
      setState(() {
        _currentStep++;
      });
    }
  }

  void _toggleVoiceDictation(TextEditingController controller) async {
    if (_isListeningVoice) {
      await VoiceDictationService().stopListening();
      setState(() => _isListeningVoice = false);
    } else {
      setState(() => _isListeningVoice = true);
      final started = await VoiceDictationService().startListening(
        onResult: (words) {
          if (mounted && words.isNotEmpty) {
            setState(() {
              controller.text = words;
              controller.selection = TextSelection.fromPosition(
                TextPosition(offset: controller.text.length),
              );
            });
          }
        },
        onListeningChanged: (listening) {
          if (mounted) {
            setState(() => _isListeningVoice = listening);
          }
        },
        onError: (errMsg) {
          if (mounted) {
            setState(() => _isListeningVoice = false);
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(errMsg), duration: const Duration(seconds: 2)),
            );
          }
        },
      );
      if (!started && mounted) {
        setState(() => _isListeningVoice = false);
      }
    }
  }

  void _finishWizard() async {
    // Boş kalan soru kontrolü: "Boş yerler var ise boş yerleri tamamlaması için yönlendirecek."
    final missing = <int>[];
    for (int i = 1; i <= 13; i++) {
      if (!_currentAnswers.containsKey(i) || _currentAnswers[i]!.trim().isEmpty) {
        missing.add(i);
      }
    }

    if (missing.isNotEmpty) {
      _speak('Planı tamamlamak için henüz cevaplanmamış sorular var. Lütfen boş soruları tamamla.');
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Lütfen ${missing.join(", ")}. soruları da cevaplayın.'),
          backgroundColor: const Color(0xFFEF4444),
          behavior: SnackBarBehavior.floating,
        ),
      );
      setState(() {
        _currentStep = missing.first - 1;
      });
      _speakStep();
      return;
    }

    _inactivityHelp.stop();

    final newPlan = FreeTimePlan(
      id: DateTime.now().millisecondsSinceEpoch.toString(),
      activityTitle: _selectedActivityTitle,
      activityEmoji: _selectedActivityEmoji,
      dayTitle: _selectedDayTitle,
      answers: Map<int, String>.from(_currentAnswers),
      createdAt: DateTime.now(),
    );

    _savedPlans.insert(0, newPlan);
    await FreeTimePlan.savePlans(_savedPlans);

    // Adımlar tamamlandığında önce tüm adımların yer aldığı liste gösterilir
    setState(() {
      _isWizardActive = false;
      _showingSummaryPlan = newPlan;
      _activeBookletPlan = null;
    });

    _speak('Tebrikler! 13 adımlık serbest zaman planın hazırlandı. Tüm adımları inceleyebilir ve Başla diyerek adım adım rehbere geçebilirsin.');
  }

  void _deletePlan(String id) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('Etkinlik Planını Sil', style: TextStyle(fontWeight: FontWeight.bold)),
        content: const Text('Bu serbest zaman etkinliği planını silmek istediğinden emin misin?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFEF4444)),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sil', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );

    if (confirm == true) {
      setState(() {
        _savedPlans.removeWhere((p) => p.id == id);
        if (_activeBookletPlan?.id == id) _activeBookletPlan = null;
        if (_showingSummaryPlan?.id == id) _showingSummaryPlan = null;
      });
      await FreeTimePlan.savePlans(_savedPlans);
      _speak('Etkinlik planı silindi.');
    }
  }

  // Destek kişisinden ve dijital asistandan yardım isteme diyaloğu
  void _showAssistanceDialog() async {
    final prefs = await SharedPreferences.getInstance();
    final coachPhone = prefs.getString('user_coach_phone') ?? '0555 123 4567';
    final familyPhone = prefs.getString('user_family_phone') ?? '0555 987 6543';
    final qData = FreeTimePlan.questions[_currentStep];
    final qTitle = qData['question'] as String;
    final options = qData['options'] as List<String>;

    if (!mounted) return;

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(Icons.support_agent_rounded, color: Color(0xFF7C3AED), size: 28),
            SizedBox(width: 8),
            Text('Yardım ve Destek', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Bu soruya ($qTitle) cevap verirken takıldın mı? Destek kişinden veya dijital asistandan yardım alabilirsin:',
              style: const TextStyle(fontSize: 13.5, color: Color(0xFF475569)),
            ),
            const SizedBox(height: 16),
            ListTile(
              leading: const CircleAvatar(backgroundColor: Color(0xFFDCFCE7), child: Icon(Icons.phone_rounded, color: Color(0xFF16A34A))),
              title: const Text('Destek Kişimi Ara', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
              subtitle: Text('Tel: $familyPhone / $coachPhone', style: const TextStyle(fontSize: 12)),
              onTap: () {
                Navigator.pop(ctx);
                _speak('Destek kişinin telefon numarası aranıyor.');
              },
            ),
            const Divider(),
            ListTile(
              leading: const CircleAvatar(backgroundColor: Color(0xFFEDE9FE), child: Icon(Icons.smart_toy_rounded, color: Color(0xFF7C3AED))),
              title: const Text('Dijital Asistan Önerisi', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
              subtitle: Text(options.isNotEmpty ? 'Öneri: "${options.first}"' : 'En uygun seçeneği belirle', style: const TextStyle(fontSize: 12)),
              onTap: () {
                Navigator.pop(ctx);
                if (options.isNotEmpty) {
                  _answerCurrentQuestion(options.first);
                }
              },
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Kapat'),
          ),
        ],
      ),
    );
  }

  // Etkinlik Ayrıntı Rehberi (Sinema, Müze, Kafe vb. detayları)
  void _showActivityDetailsModal() {
    final info = FreeTimeActivityInfoService.getInfoFor(_selectedActivityTitle);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        height: MediaQuery.of(context).size.height * 0.78,
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                margin: const EdgeInsets.only(top: 12, bottom: 8),
                width: 44,
                height: 5,
                decoration: BoxDecoration(color: Colors.grey.shade300, borderRadius: BorderRadius.circular(10)),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
              child: Row(
                children: [
                  Text(info.emoji, style: const TextStyle(fontSize: 28)),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      info.title,
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: Color(0xFF1E293B)),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  // Yakındaki Mekanlar
                  const Text(
                    '📍 Yakındaki Mekanlar ve Salonlar',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF7C3AED)),
                  ),
                  const SizedBox(height: 8),
                  ...info.places.map((p) => Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            const Icon(Icons.location_on_rounded, size: 18, color: Color(0xFF7C3AED)),
                            const SizedBox(width: 8),
                            Expanded(child: Text(p, style: const TextStyle(fontSize: 14, color: Color(0xFF334155)))),
                          ],
                        ),
                      )),
                  const SizedBox(height: 18),

                  // Öne Çıkanlar (Vizyondaki filmler veya sergiler)
                  const Text(
                    '🍿 Vizyondaki Filmler & Öne Çıkanlar',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF16A34A)),
                  ),
                  const SizedBox(height: 8),
                  ...info.highlights.map((h) => Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            const Icon(Icons.check_circle_outline_rounded, size: 18, color: Color(0xFF16A34A)),
                            const SizedBox(width: 8),
                            Expanded(child: Text(h, style: const TextStyle(fontSize: 14, color: Color(0xFF334155)))),
                          ],
                        ),
                      )),
                  const SizedBox(height: 18),

                  // İpuçları & Sesli Bilgilendirme
                  const Text(
                    '💡 Önemli İpuçları & Kurallar',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFFD97706)),
                  ),
                  const SizedBox(height: 8),
                  ...info.tips.map((t) => Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Icon(Icons.tips_and_updates_rounded, size: 18, color: Color(0xFFD97706)),
                            const SizedBox(width: 8),
                            Expanded(child: Text(t, style: const TextStyle(fontSize: 13.5, color: Color(0xFF475569)))),
                          ],
                        ),
                      )),
                ],
              ),
            ),
          ],
        ),
      ),
    );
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
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded, color: AppColors.textPrimary),
          onPressed: () {
            if (_isWizardActive) {
              setState(() => _isWizardActive = false);
              _inactivityHelp.stop();
            } else if (_activeBookletPlan != null) {
              setState(() {
                _showingSummaryPlan = _activeBookletPlan;
                _activeBookletPlan = null;
              });
            } else if (_showingSummaryPlan != null) {
              setState(() => _showingSummaryPlan = null);
            } else {
              Navigator.pop(context);
            }
          },
        ),
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.celebration_rounded, color: Color(0xFF7C3AED)),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                _isWizardActive
                    ? 'Etkinlik Planlama'
                    : (_activeBookletPlan != null
                        ? 'Rehber Kitapçık'
                        : (_showingSummaryPlan != null ? 'Tüm Adımların Listesi' : 'Serbest Zaman Planlama')),
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold, fontSize: 16),
              ),
            ),
          ],
        ),
        actions: [
          const ModuleGuideInfoButton(moduleKey: 'free_time'),
          if (!_isWizardActive && _activeBookletPlan == null && _showingSummaryPlan == null)
            IconButton(
              icon: const Icon(Icons.calendar_month_rounded, color: AppColors.buttonIndigo),
              tooltip: 'Takvime Git',
              onPressed: () {
                Navigator.push(context, MaterialPageRoute(builder: (_) => const CalendarScreen())).then((_) => _loadInitialData());
              },
            ),
          if (_isWizardActive) ...[
            IconButton(
              icon: const Icon(Icons.lightbulb_rounded, color: Colors.amber),
              tooltip: 'Etkinlik Ayrıntıları & Rehber',
              onPressed: _showActivityDetailsModal,
            ),
            IconButton(
              icon: const Icon(Icons.support_agent_rounded, color: Color(0xFF7C3AED)),
              tooltip: 'Destek Kişimden / Asistandan Yardım İste',
              onPressed: _showAssistanceDialog,
            ),
            TextButton.icon(
              icon: const Icon(Icons.check_circle_rounded, color: Color(0xFF16A34A), size: 20),
              label: const Text('Bitir', style: TextStyle(color: Color(0xFF16A34A), fontWeight: FontWeight.bold, fontSize: 15)),
              onPressed: _finishWizard,
            ),
          ],
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _isWizardActive
              ? _buildWizardView()
              : (_showingSummaryPlan != null
                  ? _buildSummaryListView(_showingSummaryPlan!)
                  : (_activeBookletPlan != null ? _buildBookletReaderView() : _buildMainListView())),
    );
  }

  /// Ana Görünüm: Takvim Entegrasyon Kartı + Kayıtlı Kitapçıklar + Yeni Ekle Butonu
  Widget _buildMainListView() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        // ─── 1. BÖLÜM: TAKVİM ENTEGRASYON BİLGİ KUTUSU ───
        if (_calendarSzActivities.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF7C3AED), Color(0xFF9333EA)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(20),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF7C3AED).withValues(alpha: 0.3),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.event_available_rounded, color: Colors.white, size: 26),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Takviminde Planladığın Etkinlikler',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                const Text(
                  'Haftalık takviminde serbest zaman etkinliklerin var. Bir tanesini seçip 13 adımlık detaylı rehberini oluşturmak ister misin?',
                  style: TextStyle(color: Colors.white70, fontSize: 13.5, height: 1.4),
                ),
                const SizedBox(height: 14),
                ..._calendarSzActivities.map((item) {
                  final act = item['activity'] as CalendarActivity;
                  final dayStr = item['dayTitle'] as String;
                  final slotStr = item['slotTitle'] as String;

                  return Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: Colors.white.withValues(alpha: 0.3)),
                    ),
                    child: Row(
                      children: [
                        Text(act.emoji, style: const TextStyle(fontSize: 24)),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(act.title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 14.5)),
                              Text('$dayStr • $slotStr', style: const TextStyle(color: Colors.white70, fontSize: 12)),
                            ],
                          ),
                        ),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: const Color(0xFF7C3AED),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            visualDensity: VisualDensity.compact,
                          ),
                          onPressed: () => _startPlanning(title: act.title, emoji: act.emoji, dayTitle: dayStr),
                          child: const Text('Planla ✍️', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                        ),
                      ],
                    ),
                  );
                }),
              ],
            ),
          ),
          const SizedBox(height: 20),
        ] else ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFF7C3AED).withValues(alpha: 0.1),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.info_outline_rounded, color: Color(0xFF7C3AED), size: 32),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Takviminde Serbest Zaman Yok',
                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF1E293B)),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Haftalık takviminde henüz bir serbest zaman etkinliği planlamamışsın. Takvimine yeşil kutulara etkinlik ekleyebilir veya doğrudan aşağıdan yeni bir etkinlik seçebilirsin.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Color(0xFF64748B), fontSize: 13, height: 1.4),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.buttonIndigo,
                    side: const BorderSide(color: AppColors.buttonIndigo),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  icon: const Icon(Icons.calendar_today_rounded, size: 18),
                  label: const Text('Takvime Git & Ekle'),
                  onPressed: () {
                    Navigator.push(context, MaterialPageRoute(builder: (_) => const CalendarScreen())).then((_) => _loadInitialData());
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
        ],

        // ─── 2. BÖLÜM: YENİ ETKİNLİK EKLE BUTONU ───
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Flexible(
              child: Text(
                'Kitapçıklarım',
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: Color(0xFF1E293B)),
              ),
            ),
            const SizedBox(width: 8),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF7C3AED),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              ),
              icon: const Icon(Icons.add_rounded, size: 18),
              label: const Text('Yeni Plan', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
              onPressed: _showAddNewActivityModal,
            ),
          ],
        ),
        const SizedBox(height: 12),

        // ─── 3. BÖLÜM: HAZIR KİTAPÇIKLAR LİSTESİ ───
        if (_savedPlans.isEmpty)
          Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: Center(
              child: Column(
                children: [
                  const Icon(Icons.auto_stories_rounded, size: 48, color: Color(0xFFCBD5E1)),
                  const SizedBox(height: 12),
                  const Text(
                    'Henüz Oluşturulmuş Kitapçık Yok',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF475569)),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Bir etkinlik seçip 13 soruyu cevaplayarak adım adım rehber kitapçığını oluşturabilirsin.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF7C3AED),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                    ),
                    icon: const Icon(Icons.add_rounded, size: 20),
                    label: const Text('Etkinlik Ekle & Planla', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5)),
                    onPressed: _showAddNewActivityModal,
                  ),
                ],
              ),
            ),
          )
        else
          ..._savedPlans.map((plan) {
            return Card(
              margin: const EdgeInsets.only(bottom: 12),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
              elevation: 1,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            color: const Color(0xFF7C3AED).withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Center(child: Text(plan.activityEmoji, style: const TextStyle(fontSize: 26))),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                plan.activityTitle,
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF1E293B)),
                              ),
                              if (plan.dayTitle.isNotEmpty)
                                Text(
                                  plan.dayTitle,
                                  style: const TextStyle(color: Color(0xFF64748B), fontSize: 12.5),
                                ),
                            ],
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFFEF4444)),
                          tooltip: 'Kitapçığı Sil',
                          onPressed: () => _deletePlan(plan.id),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.menu_book_rounded, color: Color(0xFF7C3AED), size: 20),
                          const SizedBox(width: 8),
                          const Text('13 Sayfalık Adım Adım Rehber Hazır', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 12.5, color: Color(0xFF475569))),
                          const Spacer(),
                          Text('${plan.answers.length}/13 Tamamlandı', style: const TextStyle(fontSize: 11.5, color: Color(0xFF16A34A), fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 11),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            icon: const Icon(Icons.format_list_numbered_rounded, size: 18),
                            label: const Text('13 Adımı Gör', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                            onPressed: () {
                              setState(() {
                                _showingSummaryPlan = plan;
                              });
                            },
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF7C3AED),
                              foregroundColor: Colors.white,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              padding: const EdgeInsets.symmetric(vertical: 11),
                            ),
                            icon: const Icon(Icons.play_arrow_rounded, size: 20),
                            label: const Text('Başla ▶️', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                            onPressed: () {
                              setState(() {
                                _activeBookletPlan = plan;
                                _bookletPageIndex = 0;
                              });
                              _speak('${plan.activityTitle} rehberi açıldı. 1. sayfa.');
                            },
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          }),
      ],
    );
  }

  void _showAddNewActivityModal() {
    // 12 Serbest Zaman Etkinliği (SZ listesi)
    final szActivities = CalendarActivity.predefinedActivities.where((a) => a.isFreeTime).toList();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        height: MediaQuery.of(context).size.height * 0.75,
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: Column(
          children: [
            Container(
              margin: const EdgeInsets.only(top: 12),
              width: 44,
              height: 5,
              decoration: BoxDecoration(color: Colors.grey.shade300, borderRadius: BorderRadius.circular(10)),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: Row(
                children: [
                  const Icon(Icons.celebration_rounded, color: Color(0xFF7C3AED), size: 26),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Text(
                      'Serbest Zaman Etkinliği Seç',
                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
                    ),
                  ),
                  IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(ctx)),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: szActivities.length,
                itemBuilder: (context, idx) {
                  final act = szActivities[idx];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    elevation: 0,
                    color: const Color(0xFFF8FAFC),
                    child: ListTile(
                      leading: Text(act.emoji, style: const TextStyle(fontSize: 26)),
                      title: Text(act.title, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                      trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 16, color: Color(0xFF7C3AED)),
                      onTap: () {
                        Navigator.pop(ctx);
                        _showWeekSlotPickerModal(act);
                      },
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// İçinde bulunulan haftanın takvim slot seçicisi:
  /// - Uygun boşluklar YEŞİL renktedir.
  /// - Banner ve sesli uyarı: "Yeşil renkli yerlerden seç"
  /// - Dolu veya yemek slotuna basılırsa: "Burası dolu, yeşillerden seç!" uyarısı.
  /// - Yeşil slot seçilince takvim güncellenir ve 13 adımlık soru sihirbazına geçilir.
  Future<void> _showWeekSlotPickerModal(CalendarActivity selectedActivity) async {
    final currentMonday = RoutineCalendarService.getMondayOfWeek(DateTime.now());
    final weekSchedule = await RoutineCalendarService.loadWeekSchedule(currentMonday);

    // Varsayılan olarak bugünün gününü seçelim (0: Pazartesi .. 6: Pazar)
    int selectedDayIndex = (DateTime.now().weekday - 1).clamp(0, 6);

    if (!mounted) return;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setModalState) {
          final dayName = RoutineCalendarService.dayNames[selectedDayIndex];
          final dayFormatted = RoutineCalendarService.formatDayHeader(currentMonday, selectedDayIndex);

          return Container(
            height: MediaQuery.of(context).size.height * 0.88,
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Tutamaç
                Center(
                  child: Container(
                    margin: const EdgeInsets.only(top: 12, bottom: 8),
                    width: 44,
                    height: 5,
                    decoration: BoxDecoration(color: Colors.grey.shade300, borderRadius: BorderRadius.circular(10)),
                  ),
                ),

                // Başlık & Kapat Butonu
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: const Color(0xFF7C3AED).withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(selectedActivity.emoji, style: const TextStyle(fontSize: 22)),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              selectedActivity.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF1E293B)),
                            ),
                            const Text(
                              'Haftalık Takvimde Zaman Seç',
                              style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                ),

                // 🟢 ZORUNLU REHBER BANNER: "Yeşil renkli yerlerden seç"
                Container(
                  margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFDCFCE7),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: const Color(0xFF22C55E), width: 2),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF22C55E).withValues(alpha: 0.15),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(6),
                        decoration: const BoxDecoration(
                          color: Color(0xFF16A34A),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.touch_app_rounded, color: Colors.white, size: 20),
                      ),
                      const SizedBox(width: 12),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Yeşil renkli yerlerden seç',
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 15,
                                color: Color(0xFF15803D),
                              ),
                            ),
                            SizedBox(height: 2),
                            Text(
                              'Bu hafta için boş ve uygun zamanlar yeşil renktedir. Dolu yerler seçilemez.',
                              style: TextStyle(
                                fontSize: 12,
                                color: Color(0xFF166534),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                // GÜN SEÇİCİ (Haftanın 7 Günü - Sadece İçinde Bulunulan Hafta)
                Container(
                  height: 64,
                  margin: const EdgeInsets.symmetric(vertical: 8),
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    itemCount: 7,
                    itemBuilder: (context, dIdx) {
                      final isSelected = dIdx == selectedDayIndex;
                      final dayDate = currentMonday.add(Duration(days: dIdx));
                      final dayShortName = RoutineCalendarService.dayNames[dIdx].substring(0, 3);

                      // Günün uygun boşluğu var mı kontrolü
                      bool hasGreenSlot = false;
                      for (int s in [0, 2, 4]) {
                        if ((weekSchedule[dIdx]?[s]?.length ?? 0) < 3) {
                          hasGreenSlot = true;
                          break;
                        }
                      }

                      return GestureDetector(
                        onTap: () {
                          setModalState(() {
                            selectedDayIndex = dIdx;
                          });
                        },
                        child: Container(
                          width: 68,
                          margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                          decoration: BoxDecoration(
                            color: isSelected ? const Color(0xFF7C3AED) : Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: isSelected
                                  ? const Color(0xFF7C3AED)
                                  : (hasGreenSlot ? const Color(0xFF86EFAC) : const Color(0xFFE2E8F0)),
                              width: isSelected ? 2 : 1.5,
                            ),
                            boxShadow: isSelected
                                ? [
                                    BoxShadow(
                                      color: const Color(0xFF7C3AED).withValues(alpha: 0.3),
                                      blurRadius: 6,
                                      offset: const Offset(0, 2),
                                    )
                                  ]
                                : null,
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                dayShortName,
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 13,
                                  color: isSelected ? Colors.white : const Color(0xFF334155),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${dayDate.day}',
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 15,
                                  color: isSelected ? Colors.white : const Color(0xFF0F172A),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Container(
                                width: 6,
                                height: 6,
                                decoration: BoxDecoration(
                                  color: isSelected
                                      ? Colors.white
                                      : (hasGreenSlot ? const Color(0xFF22C55E) : const Color(0xFFEF4444)),
                                  shape: BoxShape.circle,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),

                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                  child: Row(
                    children: [
                      const Icon(Icons.calendar_today_rounded, size: 16, color: Color(0xFF64748B)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          dayFormatted,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF475569)),
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text(
                        '🟢 Boş / Seçilebilir',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 11.5, color: Color(0xFF15803D)),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 12),

                // 5 ZAMAN DİLİMİ (SLOTLAR) LİSTESİ
                Expanded(
                  child: ListView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                    itemCount: 5,
                    itemBuilder: (context, slotIdx) {
                      final slotTitle = RoutineCalendarService.slotTitles[slotIdx];
                      final isMeal = RoutineCalendarService.isMealSlot(slotIdx);
                      final currentTasks = weekSchedule[selectedDayIndex]?[slotIdx] ?? [];
                      final isFull = isMeal || currentTasks.length >= 3;

                      if (!isFull) {
                        // 🟢 YEŞİL RENKTE UYGUN BOŞLUK
                        return Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF0FDF4),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: const Color(0xFF22C55E), width: 2.2),
                            boxShadow: [
                              BoxShadow(
                                color: const Color(0xFF22C55E).withValues(alpha: 0.12),
                                blurRadius: 8,
                                offset: const Offset(0, 3),
                              ),
                            ],
                          ),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(18),
                            onTap: () async {
                              // YEŞİL SLOT SEÇİLDİ!
                              // 1. Etkinliği takvime ekle
                              weekSchedule[selectedDayIndex]![slotIdx]!.add(selectedActivity);
                              await RoutineCalendarService.saveWeekSchedule(currentMonday, weekSchedule);

                              // 2. Takvim senkronizasyonunu yenile
                              await _loadInitialData();

                              // 3. Modalı kapat
                              if (ctx.mounted && Navigator.canPop(ctx)) {
                                Navigator.pop(ctx);
                              }

                              if (!context.mounted) return;
                              ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text('🎉 ${selectedActivity.title}, $dayName takvimine eklendi!'),
                                    backgroundColor: const Color(0xFF16A34A),
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );

                              // 5. 13 Adımlık Soru Sihirbazını Başlat
                              final fullDayTitle = '${RoutineCalendarService.formatDayHeader(currentMonday, selectedDayIndex)} • $slotTitle';
                              _startPlanning(
                                title: selectedActivity.title,
                                emoji: selectedActivity.emoji,
                                dayTitle: fullDayTitle,
                              );
                            },
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF22C55E).withValues(alpha: 0.2),
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(Icons.check_circle_rounded, color: Color(0xFF16A34A), size: 28),
                                  ),
                                  const SizedBox(width: 14),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          slotTitle,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.bold,
                                            fontSize: 15,
                                            color: Color(0xFF14532D),
                                          ),
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          currentTasks.isEmpty
                                              ? '🟢 Tamamen Boş • Buraya Ekle'
                                              : '🟢 ${3 - currentTasks.length} Boşluk Kaldı • Buraya Ekle',
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w600,
                                            color: Color(0xFF15803D),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF16A34A),
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: const Text(
                                      'SEÇ 🟢',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontWeight: FontWeight.bold,
                                        fontSize: 13,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      } else {
                        // ⛔ DOLU / KİLİTLİ SLOT
                        return Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: const Color(0xFFCBD5E1), width: 1.5),
                          ),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(18),
                            onTap: () {
                              // DOLU YERE BASILDI!
                              _speak('Burası dolu, yeşillerden seç!');
                              ScaffoldMessenger.of(context).hideCurrentSnackBar();
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Row(
                                    children: [
                                      Icon(Icons.warning_amber_rounded, color: Colors.white),
                                      SizedBox(width: 10),
                                      Expanded(
                                        child: Text(
                                          'Burası dolu, yeşillerden seç!',
                                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                        ),
                                      ),
                                    ],
                                  ),
                                  backgroundColor: Color(0xFFEF4444),
                                  duration: Duration(seconds: 3),
                                  behavior: SnackBarBehavior.floating,
                                ),
                              );
                            },
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: Colors.grey.shade200,
                                      shape: BoxShape.circle,
                                    ),
                                    child: Icon(
                                      isMeal ? Icons.lock_clock_rounded : Icons.do_not_disturb_on_rounded,
                                      color: const Color(0xFF94A3B8),
                                      size: 26,
                                    ),
                                  ),
                                  const SizedBox(width: 14),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          slotTitle,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w600,
                                            fontSize: 14.5,
                                            color: Color(0xFF64748B),
                                          ),
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          isMeal ? '⛔ Yemek Zamanı (Sabit ve Kilitli)' : '⛔ Burası Dolu (3/3 Etkinlik)',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF94A3B8),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                    decoration: BoxDecoration(
                                      color: Colors.grey.shade200,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: const Text(
                                      'DOLU ⛔',
                                      style: TextStyle(
                                        color: Color(0xFF64748B),
                                        fontWeight: FontWeight.bold,
                                        fontSize: 11.5,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      }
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

  /// 13 Adımlık Soru Sihirbazı Görünümü (Çalışma Kağıdına Göre Sıralı)
  Widget _buildWizardView() {
    final qData = FreeTimePlan.questions[_currentStep];
    final qTitle = qData['question'] as String;
    final qIcon = qData['icon'] as String;
    final qHint = qData['hint'] as String;
    final options = qData['options'] as List<String>;
    final existingAnswer = _currentAnswers[_currentStep + 1] ?? '';

    final textCtrl = TextEditingController(text: existingAnswer);

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Adım İlerleme Çubuğu (1..13)
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Soru ${_currentStep + 1} / 13',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF7C3AED)),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  '$_selectedActivityEmoji $_selectedActivityTitle',
                  textAlign: TextAlign.end,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: Color(0xFF475569)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: (_currentStep + 1) / 13,
            backgroundColor: const Color(0xFFE2E8F0),
            color: const Color(0xFF7C3AED),
            minHeight: 8,
            borderRadius: BorderRadius.circular(6),
          ),
          const SizedBox(height: 16),

          // Soru Kartı
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(qIcon, style: const TextStyle(fontSize: 32)),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Text(
                        qTitle,
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: Color(0xFF1E293B), height: 1.3),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(qHint, style: const TextStyle(fontSize: 13, color: Color(0xFF64748B))),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    InkWell(
                      onTap: _showActivityDetailsModal,
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.amber.shade50,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Colors.amber.shade300),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.lightbulb_rounded, size: 16, color: Colors.amber),
                            const SizedBox(width: 6),
                            Text('Ayrıntılar & İpuçları', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.amber.shade900)),
                          ],
                        ),
                      ),
                    ),
                    InkWell(
                      onTap: _showAssistanceDialog,
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFFEDE9FE),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFC4B5FD)),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.support_agent_rounded, size: 16, color: Color(0xFF7C3AED)),
                            SizedBox(width: 6),
                            Text('Yardım İste', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF6D28D9))),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),

          // Seçenekler Listesi
          const Text('Hazır Seçeneklerden Dokunarak Seç:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Color(0xFF334155))),
          const SizedBox(height: 10),
          ...options.map((opt) {
            final isSel = existingAnswer == opt;
            return GestureDetector(
              onTap: () => _answerCurrentQuestion(opt),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                decoration: BoxDecoration(
                  color: isSel ? const Color(0xFF7C3AED).withValues(alpha: 0.12) : Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: isSel ? const Color(0xFF7C3AED) : const Color(0xFFE2E8F0),
                    width: isSel ? 2 : 1,
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      isSel ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                      color: isSel ? const Color(0xFF7C3AED) : const Color(0xFF94A3B8),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        opt,
                        style: TextStyle(
                          fontWeight: isSel ? FontWeight.bold : FontWeight.w500,
                          fontSize: 15,
                          color: isSel ? const Color(0xFF7C3AED) : const Color(0xFF1E293B),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),

          const SizedBox(height: 10),
          // Veya Kendi Yanıtını Yaz
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFE2E8F0))),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Veya Kendi Yanıtını Yaz:', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: Color(0xFF475569))),
                const SizedBox(height: 8),
                Row(
                  children: [
                    // Mikrofon ile Sesle Yazdırma
                    Container(
                      margin: const EdgeInsets.only(right: 8),
                      decoration: BoxDecoration(
                        color: _isListeningVoice ? const Color(0xFFFEE2E2) : const Color(0xFFF5F3FF),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: _isListeningVoice ? const Color(0xFFEF4444) : const Color(0xFFDDD6FE),
                        ),
                      ),
                      child: IconButton(
                        icon: Icon(
                          _isListeningVoice ? Icons.mic_rounded : Icons.mic_none_rounded,
                          color: _isListeningVoice ? const Color(0xFFEF4444) : const Color(0xFF7C3AED),
                          size: 24,
                        ),
                        tooltip: _isListeningVoice ? 'Dinleniyor (Durdur)' : 'Sesle Yazdır (Mikrofon)',
                        onPressed: () => _toggleVoiceDictation(textCtrl),
                      ),
                    ),
                    Expanded(
                      child: TextField(
                        controller: textCtrl,
                        decoration: InputDecoration(
                          hintText: _isListeningVoice ? 'Seni dinliyorum, konuş...' : 'Cevabını buraya yaz...',
                          hintStyle: TextStyle(
                            color: _isListeningVoice ? const Color(0xFFEF4444) : const Color(0xFF94A3B8),
                          ),
                          filled: true,
                          fillColor: _isListeningVoice ? const Color(0xFFFEF2F2) : const Color(0xFFF8FAFC),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF7C3AED),
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                      ),
                      onPressed: () {
                        if (_isListeningVoice) {
                          _toggleVoiceDictation(textCtrl);
                        }
                        final val = textCtrl.text.trim();
                        if (val.isNotEmpty) {
                          _answerCurrentQuestion(val);
                        }
                      },
                      child: const Text('Kaydet'),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          // İleri / Geri & Bitir Butonları
          Row(
            children: [
              if (_currentStep > 0)
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: () {
                      setState(() => _currentStep--);
                      _speakStep();
                    },
                    child: const Text('Önceki Soru'),
                  ),
                ),
              if (_currentStep > 0) const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: _currentStep == 12 ? const Color(0xFF16A34A) : const Color(0xFF7C3AED),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: () {
                    if (_currentStep == 12) {
                      _finishWizard();
                    } else {
                      setState(() => _currentStep++);
                      _speakStep();
                    }
                  },
                  child: Text(
                    _currentStep == 12 ? 'Planlamayı Bitir ✅' : 'Sonraki Soru ➡️',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// 13 Adımın Listesi (Tüm Adımlar Özeti Görünümü)
  /// Kullanıcı İsteği: "Adımlar tamamlandığında tüm adımların yer aldığı liste görebilecek. Sonra 'başla' dediğinde adım adım yönlendirme yapacak."
  Widget _buildSummaryListView(FreeTimePlan plan) {
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        // Başlık Kartı
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF7C3AED), Color(0xFF6D28D9)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(22),
            boxShadow: [
              BoxShadow(color: const Color(0xFF7C3AED).withValues(alpha: 0.3), blurRadius: 10, offset: const Offset(0, 4)),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text(plan.activityEmoji, style: const TextStyle(fontSize: 32)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          plan.activityTitle,
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18),
                        ),
                        if (plan.dayTitle.isNotEmpty)
                          Text(plan.dayTitle, style: const TextStyle(color: Colors.white70, fontSize: 13)),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(12)),
                    child: const Text('13 / 13 Adım', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12)),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Text(
                'Tüm planlama adımların tamamlandı. Aşağıda tüm adımları görebilir, "Başla" tuşuna basarak etkinliği uygularken adım adım yönlendirmeden faydalanabilirsin.',
                style: TextStyle(color: Colors.white, fontSize: 13, height: 1.4),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: const Color(0xFF7C3AED),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  icon: const Icon(Icons.play_circle_fill_rounded, size: 24),
                  label: const Text('Başla (Adım Adım Yönlendir)', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                  onPressed: () {
                    setState(() {
                      _activeBookletPlan = plan;
                      _bookletPageIndex = 0;
                      _showingSummaryPlan = null;
                    });
                    _speak('${plan.activityTitle} rehberi açıldı. 1. sayfa.');
                  },
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),

        // 13 Adımın Listesi
        const Text(
          '13 Planlama Adımın:',
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF1E293B)),
        ),
        const SizedBox(height: 10),
        ...FreeTimePlan.questions.map((q) {
          final stepNum = q['step'] as int;
          final qTitle = q['question'] as String;
          final icon = q['icon'] as String;
          final ans = plan.answers[stepNum] ?? 'Belirtilmedi';

          return Card(
            margin: const EdgeInsets.only(bottom: 10),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            elevation: 0,
            color: Colors.white,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: const Color(0xFF7C3AED).withValues(alpha: 0.12),
                      shape: BoxShape.circle,
                    ),
                    child: Center(child: Text(icon, style: const TextStyle(fontSize: 20))),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          qTitle,
                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: Color(0xFF64748B)),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          ans,
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF1E293B)),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.volume_up_rounded, color: Color(0xFF7C3AED), size: 20),
                    tooltip: 'Seslendir',
                    onPressed: () => _speak('$qTitle. Planın: $ans'),
                  ),
                ],
              ),
            ),
          );
        }),
        const SizedBox(height: 16),

        // Silme Seçeneği
        Center(
          child: TextButton.icon(
            style: TextButton.styleFrom(foregroundColor: const Color(0xFFEF4444)),
            icon: const Icon(Icons.delete_outline_rounded),
            label: const Text('Bu Planı Sil'),
            onPressed: () => _deletePlan(plan.id),
          ),
        ),
      ],
    );
  }

  /// 13 Sayfalık Sıralı Rehber Kitapçık Okuyucu Görünümü ("Başla" modu)
  Widget _buildBookletReaderView() {
    final plan = _activeBookletPlan!;
    final totalPages = 13;
    final currentQ = FreeTimePlan.questions[_bookletPageIndex];
    final answerText = plan.answers[_bookletPageIndex + 1] ?? 'Belirtilmedi';

    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          // Sayfa Başlığı, Özet Tuşu & Seslendir
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Sayfa ${_bookletPageIndex + 1} / $totalPages',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF7C3AED)),
              ),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextButton.icon(
                    icon: const Icon(Icons.format_list_bulleted_rounded, size: 18),
                    label: const Text('Tüm Adımlar'),
                    onPressed: () {
                      setState(() {
                        _showingSummaryPlan = plan;
                        _activeBookletPlan = null;
                      });
                    },
                  ),
                  IconButton(
                    icon: const Icon(Icons.volume_up_rounded, color: Color(0xFF7C3AED), size: 28),
                    tooltip: 'Sesli Oku',
                    onPressed: () => _speak('${currentQ['question']}. Cevabın: $answerText'),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: (_bookletPageIndex + 1) / totalPages,
            backgroundColor: const Color(0xFFE2E8F0),
            color: const Color(0xFF7C3AED),
            minHeight: 8,
            borderRadius: BorderRadius.circular(6),
          ),
          const SizedBox(height: 24),

          // Büyük Kitapçık Sayfası Kartı
          Expanded(
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(28),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.06),
                    blurRadius: 16,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 80,
                    height: 80,
                    decoration: BoxDecoration(
                      color: const Color(0xFF7C3AED).withValues(alpha: 0.12),
                      shape: BoxShape.circle,
                    ),
                    child: Center(
                      child: Text(currentQ['icon'] as String, style: const TextStyle(fontSize: 40)),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    currentQ['question'] as String,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 24),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF5F3FF),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: const Color(0xFFDDD6FE)),
                    ),
                    child: Column(
                      children: [
                        const Text(
                          'SENİN PLÂNIN:',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Color(0xFF7C3AED), letterSpacing: 0.8),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          answerText,
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 20, color: Color(0xFF1E293B)),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),

          // Sayfa Gezgini Butonları
          Row(
            children: [
              if (_bookletPageIndex > 0)
                Expanded(
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                    icon: const Icon(Icons.arrow_back_rounded),
                    label: const Text('Önceki Sayfa'),
                    onPressed: () {
                      setState(() => _bookletPageIndex--);
                      _speak('${FreeTimePlan.questions[_bookletPageIndex]['question']}. Cevabın: ${plan.answers[_bookletPageIndex + 1]}');
                    },
                  ),
                ),
              if (_bookletPageIndex > 0) const SizedBox(width: 14),
              Expanded(
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: _bookletPageIndex == totalPages - 1 ? const Color(0xFF16A34A) : const Color(0xFF7C3AED),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                  icon: Icon(_bookletPageIndex == totalPages - 1 ? Icons.check_circle_rounded : Icons.arrow_forward_rounded),
                  label: Text(
                    _bookletPageIndex == totalPages - 1 ? 'Kitapçığı Tamamla' : 'Sonraki Sayfa',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                  onPressed: () {
                    if (_bookletPageIndex == totalPages - 1) {
                      _speak('Harika! Serbest zaman planı kitapçığını başarıyla tamamladın. İyi eğlenceler!');
                      setState(() {
                        _showingSummaryPlan = plan;
                        _activeBookletPlan = null;
                      });
                    } else {
                      setState(() => _bookletPageIndex++);
                      _speak('${FreeTimePlan.questions[_bookletPageIndex]['question']}. Cevabın: ${plan.answers[_bookletPageIndex + 1]}');
                    }
                  },
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
