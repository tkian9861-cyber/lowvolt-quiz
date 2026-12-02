@echo off
cd /d "%~dp0"

echo.
echo   正在为「低压电工刷题工具」添加防火墙放行规则（需要管理员权限）...
echo   如果弹出 UAC 确认框，请点「是」。
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo   正在请求管理员权限...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

set RULE_NAME=LowVoltQuiz-LocalServer

netsh advfirewall firewall delete rule name="%RULE_NAME%" >nul 2>&1

netsh advfirewall firewall add rule name="%RULE_NAME%" dir=in action=allow protocol=TCP localport=8792-8803 profile=any description="Allow phone to open the local quiz site"

if %errorlevel% equ 0 (
    echo.
    echo   已完成：允许局域网设备访问本机 8792-8803 端口。
    echo   现在用手机浏览器打开命令行窗口中显示的 http://192.168.x.x:8792/index.html
) else (
    echo.
    echo   添加失败，可能是权限不足。请右键本文件 -^> 以管理员身份运行。
)

echo.
pause
