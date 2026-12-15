# Тихая Заводь 3D — Симулятор рыбака (Android / Web 3D)

Реалистичный 3D симулятор рыбалки и жизни рыбака на Three.js + Capacitor для Android.

## Автоматическая сборка APK в GitHub Releases
При синхронизации (push в ветку `main` или `master`, либо ручном запуске через **Actions → Build & Publish Android APK Release**) GitHub Actions автоматически:
1. Собирает веб-приложение (`npm run build`).
2. Генерирует и синхронизирует Android-проект через Capacitor (`capacitor.config.ts`).
3. Устанавливает оригинальную иконку приложения во все Android-ресурсы (`mipmap-*`).
4. Компилирует готовый к установке `.apk` файл и публикует его в разделе **Releases** репозитория для скачивания на телефон.
