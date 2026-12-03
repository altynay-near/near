NEAR 14.9.1 — обновление локальной разработки
Распакуйте в новую папку, не поверх рабочей копии. Откройте папку в VS Code.
PowerShell: при необходимости $env:Path += ";C:\Node js"
 npm.cmd install
 Если npm предупреждает о скрипте esbuild: npm.cmd install-scripts approve esbuild; npm.cmd rebuild esbuild
 npm.cmd run build
 npm.cmd run dev
 Откройте app.html через Live Server. При старом SW: DevTools > Application > Service Workers > Unregister, затем Ctrl+Shift+R.
 Редактируйте src/app, app.tpl.html, parts.json, исходные CSS и JS, не генерируемые файлы.
 node_modules и .git не включены. Конфигурация Supabase сохранена; локальная копия может обращаться к рабочей базе. Используйте staging для регистрации и записи.
 Включен ранее подготовленный auth/splash patch. Таймер ошибки 10 секунд независим от основного JS, первая картинка eager, ожидание картинки ограничено. На localhost SW не регистрируется. Точная причина зависания на вашем компьютере не подтверждена.
 Проверки сборщика и синтаксиса прошли на Linux Node 22; ESLint/esbuild в этой среде отсутствуют, поэтому .min файлы собраны без сжатия. Windows, браузер, реальная регистрация и Supabase не проверены. Lockfile не создан.
