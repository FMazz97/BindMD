@echo off
rem BindMD on the command line (this folder is added to the user's PATH by the installer):
rem   bindmd <folder|file>                          opens it in BindMD (in the window already open, if any)
rem   bindmd --export <folder|file> [-o file.pdf]   makes the PDF without a window and waits for the result
setlocal
set "BINDMD_EXE=%~dp0..\BindMD.exe"
if /i "%~1"=="--export" goto wait
start "" "%BINDMD_EXE%" %*
exit /b 0
:wait
"%BINDMD_EXE%" %*
exit /b %ERRORLEVEL%
