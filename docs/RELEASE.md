# Publicar una versión

1. Sube `versionCode` y `versionName` en `android-app/app/build.gradle.kts`.
2. Actualiza `CHANGELOG.md` y el texto `body` en `.github/workflows/build-android-apk.yml`.
3. Commit y push a `main`.
4. `git tag vX.Y.Z && git push origin vX.Y.Z` → GitHub Actions compila y publica `Softfonix-RedmiNote14-arm64.apk` en Releases.
5. Verifica: `gh run list --limit 3` y `gh release view vX.Y.Z`.
El APK es de depuración (firma debug); para firma de producción habría que añadir un keystore como secreto.
