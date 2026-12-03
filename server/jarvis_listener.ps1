Add-Type -AssemblyName System.Speech
$culture = [System.Globalization.CultureInfo]::GetCultureInfo("en-US")
$recognizer = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
$grammar = New-Object System.Speech.Recognition.DictationGrammar
$recognizer.LoadGrammar($grammar)

try {
    $recognizer.SetInputToDefaultAudioDevice()
    $recognizer.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
    Write-Host "🚀 JARVIS Voice Engine Ready!" -ForegroundColor Green
    Write-Host "🎙️ Listening... Boliye: 'Jarvis open youtube' ya 'Jarvis open drive d'" -ForegroundColor Yellow
} catch {
    Write-Host "❌ Mic Error: $_" -ForegroundColor Red
    exit
}

Register-ObjectEvent -InputObject $recognizer -EventName "SpeechRecognized" -Action {
    $rawText = $Event.SourceEventArgs.Result.Text
    if (-not $rawText -or $rawText.Trim().Length -lt 2) { return }

    $text = $rawText.ToLower().Trim()

    # Check for Jarvis OR Direct Commands
    $isWakeWord = $text -match "(jarvis|javis|travis|garvis|service)"
    $isDirectCommand = $text -match "(open|play|lock|drive)"

    if ($isWakeWord -or $isDirectCommand) {
        Write-Host "🎤 Heard: $text" -ForegroundColor Cyan
        
        $clean = $text -replace "^hello jarvis|^hey jarvis|^ok jarvis|^jarvis|^javis|^travis|^garvis", ""
        $queryToSend = $clean.Trim()
        if ($queryToSend.Length -lt 2) { $queryToSend = "hello jarvis" }

        $payload = @{ question = $queryToSend } | ConvertTo-Json
        try {
            $res = Invoke-RestMethod -Uri "http://localhost:5000/api/chat" -Method Post -ContentType "application/json; charset=utf-8" -Body $payload
            if ($res.success -and $res.answer) {
                Write-Host "🤖 JARVIS: $($res.answer)" -ForegroundColor Green
                $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
                $synth.Speak($res.answer)
            }
        } catch {
            Write-Host "⚠️ Server Connection Error! Check if npm run dev is active." -ForegroundColor Red
        }
    }
} | Out-Null

while ($true) { Start-Sleep -Seconds 1 }
