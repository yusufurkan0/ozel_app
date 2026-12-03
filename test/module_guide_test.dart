import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:ozel_app/screens/launcher/calendar_screen.dart';
import 'package:ozel_app/screens/launcher/task_checklist_screen.dart';
import 'package:ozel_app/services/page_voice_service.dart';
import 'package:ozel_app/widgets/module_guide_dialog.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    ModuleGuideHelper.forceAutoShowInTests = false;
    PageVoiceService.instance.clearForTesting();
  });

  tearDown(() {
    ModuleGuideHelper.forceAutoShowInTests = false;
    PageVoiceService.instance.clearForTesting();
  });

  test('Ana ekran ve 12 modülün tamamı için az yazılı rehber tanımlı olmalı', () {
    const expectedKeys = [
      'home',
      'calendar',
      'timer',
      'tasks',
      'self_eval',
      'cash_ledger',
      'card_budget',
      'lost_sos',
      'disaster',
      'free_time',
      'kitchen',
      'games_stories',
      'support_contacts',
    ];

    for (final key in expectedKeys) {
      final info = ModuleGuideHelper.guides[key];
      expect(info, isNotNull, reason: '$key rehberi eksik');
      expect(info!.steps.length, inInclusiveRange(2, 3));
    }
  });

  testWidgets('Sayfa açıldığında rehber otomatik gelir, çarpı ile kapanır ve (i) butonuyla tekrar açılır', (tester) async {
    ModuleGuideHelper.forceAutoShowInTests = true;

    await tester.pumpWidget(const MaterialApp(home: CalendarScreen()));
    await tester.pumpAndSettle();

    // Otomatik açılan rehber görünmeli
    expect(find.text('Takvim Nasıl Kullanılır?'), findsOneWidget);
    expect(find.byIcon(Icons.close_rounded), findsOneWidget);

    // Çarpı ile kapat
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pumpAndSettle();
    expect(find.text('Takvim Nasıl Kullanılır?'), findsNothing);

    // Yukarıdaki (i) butonuna basınca tekrar açılmalı
    expect(find.byTooltip('Nasıl Kullanılır?'), findsOneWidget);
    await tester.tap(find.byTooltip('Nasıl Kullanılır?'));
    await tester.pumpAndSettle();
    expect(find.text('Takvim Nasıl Kullanılır?'), findsOneWidget);

    // Anladım ile kapat
    await tester.tap(find.text('Anladım'));
    await tester.pumpAndSettle();
    expect(find.text('Takvim Nasıl Kullanılır?'), findsNothing);
  });

  testWidgets('Görev Listesi ekranında (i) butonu rehberi açmalı', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: TaskChecklistScreen()));
    await tester.pumpAndSettle();

    expect(find.byTooltip('Nasıl Kullanılır?'), findsOneWidget);
    expect(find.byTooltip('Sesli Dinle'), findsOneWidget);
    await tester.tap(find.byTooltip('Nasıl Kullanılır?'));
    await tester.pumpAndSettle();
    expect(find.text('Görev Listesi Nasıl Kullanılır?'), findsOneWidget);
  });

  testWidgets('İsteğe bağlı ses (🔊) butonu görünür ve panelden kapatılınca gizlenir', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: CalendarScreen()));
    await tester.pumpAndSettle();

    // Varsayılan olarak ses ikonu (🔊) görünür olmalı
    expect(find.byTooltip('Sesli Dinle'), findsOneWidget);
    expect(find.byTooltip('Nasıl Kullanılır?'), findsOneWidget);

    // Panelden özel ses atanınca hasCustomVoice true olmalı
    PageVoiceService.instance.setVoiceForTesting(const PageVoiceConfig(
      moduleKey: 'calendar',
      audioUrl: '/uploads/voices/calendar_test.mp3',
      fileName: 'takvim_anlatim.mp3',
      enabled: true,
    ));
    await tester.pumpAndSettle();
    expect(PageVoiceService.instance.hasCustomVoice('calendar'), isTrue);
    expect(find.byTooltip('Sesli Dinle'), findsOneWidget);

    // Panelden bu sayfanın ses ikonu kapatılınca (enabled: false) buton gizlenmeli
    PageVoiceService.instance.setVoiceForTesting(const PageVoiceConfig(
      moduleKey: 'calendar',
      enabled: false,
    ));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Sesli Dinle'), findsNothing);
    // Bilgi (i) butonu yine görünmeye devam etmeli
    expect(find.byTooltip('Nasıl Kullanılır?'), findsOneWidget);
  });
}
