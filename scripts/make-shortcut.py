#!/usr/bin/env python3
"""用 Windows ShellLink (IShellLinkW / IPersistFile) 创建标准桌面快捷方式。

纯 ctypes 调用，不依赖 WScript.Shell，生成完整 IDList + LinkInfo + IconLocation。
"""
import ctypes
import sys
from ctypes import wintypes as w
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = str(ROOT / 'bin' / 'QuietTick.cmd')
WORKDIR = str(ROOT / 'bin')
ICON = str(ROOT / 'resources' / 'icons' / 'app.ico') + ',0'
DESCRIPTION = '静刻 QuietTick · 安静专注统计'
SHORTCUT_NAME = '静刻 QuietTick.lnk'


class GUID(ctypes.Structure):
    _fields_ = [
        ('Data1', w.DWORD), ('Data2', w.WORD), ('Data3', w.WORD),
        ('Data4', ctypes.c_ubyte * 8)
    ]


def guid(s):
    s = s.strip('{}')
    parts = s.split('-')
    d1 = int(parts[0], 16)
    d2 = int(parts[1], 16)
    d3 = int(parts[2], 16)
    d4 = bytes.fromhex(parts[3] + parts[4])
    return GUID(d1, d2, d3, (ctypes.c_ubyte * 8)(*d4))


CLSID_ShellLink = guid('00021401-0000-0000-C000-000000000046')
IID_IShellLinkW = guid('000214F9-0000-0000-C000-000000000046')
IID_IPersistFile = guid('0000010B-0000-0000-C000-000000000046')
IID_IUnknown = guid('00000000-0000-0000-C000-000000000046')

ole32 = ctypes.windll.ole32
shell32 = ctypes.windll.shell32
HRESULT = ctypes.c_long
LPWSTR = w.LPWSTR
LPCWSTR = w.LPCWSTR
PVOID = ctypes.c_void_p

# IShellLinkW vtable slots (after IUnknown 0..2)
VT = {
    'GetPath': 3, 'GetIDList': 4, 'SetIDList': 5,
    'GetDescription': 6, 'SetDescription': 7,
    'GetWorkingDirectory': 8, 'SetWorkingDirectory': 9,
    'GetArguments': 10, 'SetArguments': 11,
    'GetHotkey': 12, 'SetHotkey': 13,
    'GetShowCmd': 14, 'SetShowCmd': 15,
    'GetIconLocation': 16, 'SetIconLocation': 17,
    'SetRelativePath': 18, 'Resolve': 19, 'SetPath': 20,
}
# IPersistFile vtable slots (after IUnknown 0..2)
PF = {'GetClassID': 3, 'IsDirty': 4, 'Load': 5, 'Save': 6, 'SaveCompleted': 7, 'GetCurFile': 8}

PROTO = ctypes.WINFUNCTYPE


def call_vtbl(ptr, index, restype, *argtypes):
    vtbl = ctypes.cast(ptr, ctypes.POINTER(ctypes.POINTER(PVOID))).contents
    fn = PROTO(restype, PVOID, *argtypes)(vtbl[index])
    return fn


def check(hr, what):
    if hr < 0:
        raise OSError(f'{what} failed: HRESULT=0x{hr & 0xFFFFFFFF:08X}')


def main():
    ole32.CoInitialize(None)
    obj = PVOID()
    check(ole32.CoCreateInstance(ctypes.byref(CLSID_ShellLink), None, 1, ctypes.byref(IID_IShellLinkW), ctypes.byref(obj)),
          'CoCreateInstance(IShellLinkW)')
    try:
        check(call_vtbl(obj, VT['SetPath'], HRESULT, LPCWSTR)(obj, TARGET), 'SetPath')
        check(call_vtbl(obj, VT['SetWorkingDirectory'], HRESULT, LPCWSTR)(obj, WORKDIR), 'SetWorkingDirectory')
        check(call_vtbl(obj, VT['SetDescription'], HRESULT, LPCWSTR)(obj, DESCRIPTION), 'SetDescription')
        check(call_vtbl(obj, VT['SetShowCmd'], HRESULT, ctypes.c_int)(obj, 1), 'SetShowCmd')
        check(call_vtbl(obj, VT['Resolve'], HRESULT, PVOID, w.DWORD)(obj, None, 0), 'Resolve')
        # Resolve 可能重置图标，必须在 Resolve 之后设置 IconLocation
        check(call_vtbl(obj, VT['SetIconLocation'], HRESULT, LPCWSTR, ctypes.c_int)(obj, ICON, 0), 'SetIconLocation')

        persist = PVOID()
        check(call_vtbl(obj, 0, HRESULT, PVOID, ctypes.POINTER(PVOID))(obj, ctypes.byref(IID_IPersistFile), ctypes.byref(persist)),
              'QueryInterface(IPersistFile)')
        try:
            desktop = ctypes.create_unicode_buffer(260)
            check(shell32.SHGetFolderPathW(None, 0, None, 0, desktop), 'SHGetFolderPathW(Desktop)')
            out = Path(desktop.value) / SHORTCUT_NAME
            check(call_vtbl(persist, PF['Save'], HRESULT, LPCWSTR, w.BOOL)(persist, str(out), True), 'IPersistFile.Save')
            print('已创建快捷方式:', out)
            print('目标:', TARGET)
            print('图标:', ICON)
        finally:
            call_vtbl(persist, 2, w.ULONG)(persist)
        # 通知 Explorer 刷新图标缓存
        shell32.SHChangeNotify(0x08000000, 0x0001, None, None)
    finally:
        call_vtbl(obj, 2, w.ULONG)(obj)
        ole32.CoUninitialize()


if __name__ == '__main__':
    sys.exit(main())
