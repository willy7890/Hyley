import 'package:flutter/material.dart';

class CourtColors {
  static const green = Color(0xFF14A800);
  static const greenDark = Color(0xFF108A00);
  static const charcoal = Color(0xFF181818);
  static const bg = Color(0xFFF7F7F7);
  static const card = Color(0xFFFFFFFF);
  static const border = Color(0xFFE4E7E4);
  static const muted = Color(0xFFF0F5EE);
  static const textSecondary = Color(0xFF5E6D55);
  static const danger = Color(0xFFDC2626);
}

ThemeData buildCourtTheme({bool dark = false}) {
  final base = dark ? ThemeData.dark(useMaterial3: true) : ThemeData.light(useMaterial3: true);
  final scheme = ColorScheme.fromSeed(
    seedColor: CourtColors.green,
    brightness: dark ? Brightness.dark : Brightness.light,
    primary: dark ? const Color(0xFF1FB800) : CourtColors.green,
    surface: dark ? const Color(0xFF171D18) : CourtColors.card,
  );
  return base.copyWith(
    colorScheme: scheme,
    scaffoldBackgroundColor: dark ? const Color(0xFF0E130F) : CourtColors.bg,
    appBarTheme: AppBarTheme(
      backgroundColor: dark ? const Color(0xFF171D18) : CourtColors.card,
      foregroundColor: dark ? Colors.white : CourtColors.charcoal,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
    ),
    cardTheme: CardThemeData(
      color: dark ? const Color(0xFF171D18) : CourtColors.card,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: dark ? const Color(0xFF28332A) : CourtColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? const Color(0xFF1B241D) : Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: dark ? const Color(0xFF28332A) : CourtColors.border)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: dark ? const Color(0xFF28332A) : CourtColors.border)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: CourtColors.green, width: 1.5)),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: CourtColors.green,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        textStyle: const TextStyle(fontWeight: FontWeight.w600),
      ),
    ),
  );
}
