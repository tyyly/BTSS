@echo off
chcp 65001 > nul
echo ======================================
echo  BTSS v2 - ローカルサーバー起動
echo ======================================
echo.

where python >nul 2>&1
if %errorlevel% == 0 (
    echo [Python] http://localhost:8080 で起動します
    echo ブラウザで上記URLを開いてください
    echo 終了するには Ctrl+C を押してください
    echo.
    start "" http://localhost:8080
    python -m http.server 8080
    goto :end
)

where node >nul 2>&1
if %errorlevel% == 0 (
    echo [Node.js] npx serve で起動します
    start "" http://localhost:8080
    npx serve -p 8080 .
    goto :end
)

echo Python / Node.js が見つかりません。
echo いずれかをインストールしてください。
pause

:end
