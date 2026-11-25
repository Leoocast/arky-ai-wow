; Extras del instalador de Arky AI (electron-builder, NSIS).
;
; Al desinstalar se quita "Abrir con Windows" (el valor que crea app.setLoginItemSettings con el
; AppUserModelId de la app). Al actualizar no: el instalador nuevo desinstala el viejo y se perdería.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.arky.ai"
  ${endIf}
!macroend

; Página final con "Ejecutar Arky AI". La de electron-builder abre la app y no se cierra hasta que la
; ventana de la app aparece; el primer arranque tras instalar tarda unos segundos (Windows revisa el
; .exe recién copiado antes de ejecutarlo) y el instalador parecía colgado. Aquí el instalador se oculta
; al momento y en su lugar sale un aviso pequeño de "Abriendo Arky AI..." hasta que se ve la ventana.
!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      HideWindow

      ; Idioma del aviso: el de Windows (10 = español).
      System::Call 'kernel32::GetUserDefaultUILanguage() i .r2'
      IntOp $2 $2 & 0x3FF
      ${if} $2 == 10
        Banner::show /set 76 "Abriendo Arky AI..." "La primera vez puede tardar unos segundos."
      ${else}
        Banner::show /set 76 "Opening Arky AI..." "The first launch can take a few seconds."
      ${endif}

      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ; Igual que electron-builder: se abre como el usuario, aunque el instalador tenga permisos de admin.
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"

      ; Espera a que la ventana de Arky AI esté visible (como mucho 30 s) y quita el aviso.
      StrCpy $3 0
      ${do}
        FindWindow $4 "Chrome_WidgetWin_1" "Arky AI"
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
