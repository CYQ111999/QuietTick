@echo off
chcp 65001 >nul
rem 静刻 QuietTick 唯一启动入口：所有程序文件均位于 D 盘本目录树内
for %%I in ("%~dp0..") do set "FG_ROOT=%%~fI"
set "FOCUSGUARD_DATA_DIR=%FG_ROOT%\data"
set "ELECTRON_RUN_AS_NODE="
set "NODE_PATH=%FG_ROOT%\runtime\node_modules"
start "" "%FG_ROOT%\runtime\node_modules\electron\dist\electron.exe" "%FG_ROOT%" %*
