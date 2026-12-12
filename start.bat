@echo off
rem Assimilis Design launcher (Windows): start.bat [--mcp (default) | --daemon | --build | --test]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
