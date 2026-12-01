; Extras del instalador de Arky (electron-builder, NSIS).

; Hasta la Beta 11 la app se llamaba "Arky AI": se instalaba en ...\Programs\Arky AI con el programa
; "Arky AI.exe". Al actualizar, electron-builder vuelve a usar la carpeta de la instalación anterior
; (InstallLocation en el registro); si se llama "Arky AI", se instala en su lugar en una "Arky" al lado.
; La antigua la borra su propio desinstalador, que el instalador ejecuta antes de copiar la nueva, y los
; accesos directos "Arky AI" se cambian por "Arky". Si "Arky AI.exe" sigue abierta, el aviso de "Arky
; está abierta" la cierra igual: busca los procesos cuyo .exe está dentro de la carpeta de instalación
; (...\Programs\Arky es el principio de ...\Programs\Arky AI\Arky AI.exe).
; Los datos (%APPDATA%) los mueve la propia app al arrancar (electron/rename-userdata.cjs).
!macro customInit
  ${if} $perUserInstallationFolder != ""
  ${andIf} $INSTDIR == $perUserInstallationFolder
    Push $0
    StrCpy $0 $INSTDIR "" -8
    ${if} $0 == "\Arky AI"
      StrCpy $0 $INSTDIR -8
      StrCpy $INSTDIR "$0\Arky"
    ${endIf}
    Pop $0
  ${endIf}
!macroend

; Al desinstalar se quita "Abrir con Windows" (el valor que crea app.setLoginItemSettings con el
; AppUserModelId de la app). Al actualizar no: el instalador nuevo desinstala el viejo y se perdería.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.arky.ai"
  ${endIf}
!macroend

; Página final con "Ejecutar Arky". La de electron-builder abre la app y no se cierra hasta que la
; ventana de la app aparece; el primer arranque tras instalar tarda unos segundos (Windows revisa el
; .exe recién copiado antes de ejecutarlo) y el instalador parecía colgado. Aquí el instalador se oculta
; al momento y en su lugar sale un aviso pequeño de "Abriendo Arky..." hasta que se ve la ventana.
!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      HideWindow

      ; Idioma del aviso: el de Windows (10 = español).
      System::Call 'kernel32::GetUserDefaultUILanguage() i .r2'
      IntOp $2 $2 & 0x3FF
      ${if} $2 == 10
        Banner::show /set 76 "Abriendo Arky..." "La primera vez puede tardar unos segundos."
      ${else}
        Banner::show /set 76 "Opening Arky..." "The first launch can take a few seconds."
      ${endif}

      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ; Igual que electron-builder: se abre como el usuario, aunque el instalador tenga permisos de admin.
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"

      ; Espera a que la ventana de Arky esté visible (como mucho 30 s) y quita el aviso.
      StrCpy $3 0
      ${do}
        FindWindow $4 "Chrome_WidgetWin_1" "Arky"
        ${if} $4 <> 0
          System::Call 'user32::IsWindowVisible(p r4) i .r5'
          ${if} $5 <> 0
            ${break}
          ${endif}
        ${endif}
        Sleep 100
        IntOp $3 $3 + 1
      ${loopuntil} $3 >= 300

      Banner::destroy
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !endif
  !insertmacro MUI_PAGE_FINISH
!macroend
