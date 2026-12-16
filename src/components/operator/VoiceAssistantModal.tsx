"use client";

import React, { useEffect, useState } from "react";
import { Check, Mic, MicOff, Sparkles } from "lucide-react";
import { parseVoiceCommand, type VoiceCommand } from "@/lib/voice";
import { operatorButtonClass } from "@/components/operator/shared/OperatorUI";

interface VoiceAssistantModalProps {
  onExecuteCommand: (cmd: VoiceCommand) => void;
}

/**
 * Inline voice-assisted entry panel. Renders directly wherever placed (no
 * open/close state); high-confidence spoken or typed commands are parsed and
 * forwarded through `onExecuteCommand`.
 */
export function VoiceAssistantModal({ onExecuteCommand }: VoiceAssistantModalProps) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsedCommand, setParsedCommand] = useState<VoiceCommand | null>(null);
  const [recognition, setRecognition] = useState<any>(null);
  const [manualText, setManualText] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recog = new SpeechRecognition();
    recog.continuous = false;
    recog.interimResults = true;
    recog.lang = "en-US";

    recog.onresult = (event: any) => {
      const current = event.resultIndex;
      const text = event.results[current][0].transcript;
      setTranscript(text);
      const cmd = parseVoiceCommand(text);
      setParsedCommand(cmd);
      if (cmd.confidence > 0.88 && cmd.roll_number) {
        onExecuteCommand(cmd);
      }
    };

    recog.onend = () => {
      setIsListening(false);
    };

    setRecognition(recog);
  }, [onExecuteCommand]);

  const toggleListening = () => {
    if (!recognition) {
      // Fallback command sample for browsers without Web Speech API support
      const sample = "entry for 24JJ1A0501";
      setTranscript(sample);
      setParsedCommand(parseVoiceCommand(sample));
      return;
    }
    if (isListening) {
      recognition.stop();
      setIsListening(false);
      return;
    }
    setTranscript("");
    setParsedCommand(null);
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const cmd = parseVoiceCommand(manualText);
    setTranscript(manualText);
    setParsedCommand(cmd);
    onExecuteCommand(cmd);
    setManualText("");
  };

  const handleConfirm = () => {
    if (!parsedCommand) return;
    onExecuteCommand(parsedCommand);
    setTranscript("");
    setParsedCommand(null);
  };

  return (
    <div className="surface-card flex flex-col gap-3 bg-bg-surface p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="button"
          onClick={toggleListening}
          className={operatorButtonClass(isListening ? "danger" : "secondary", "md", "w-full sm:w-auto")}
        >
          {isListening ? (
            <MicOff className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="size-4 shrink-0" aria-hidden="true" />
          )}
          {isListening ? "Listening…" : "Voice Assistant"}
        </button>

        <form
          onSubmit={handleManualSubmit}
          className="flex min-w-0 flex-1 items-center gap-2"
        >
          <label htmlFor="voice-command-input" className="sr-only">
            Type a voice-style command
          </label>
          <input
            id="voice-command-input"
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="or type a command, e.g. 'entry 24JJ1A0501'"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg-base px-3 py-2 font-mono text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
          />
          <button
            type="submit"
            aria-label="Parse typed command"
            className={operatorButtonClass("secondary", "md", "shrink-0 px-3")}
          >
            <Sparkles className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      {transcript && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
          <span className="min-w-0 break-words font-mono text-text-secondary">
            &ldquo;{transcript}&rdquo;
          </span>
          {parsedCommand && (
            <span className="inline-flex items-center rounded-full border border-action-success/25 bg-action-success/10 px-2 py-0.5 text-[11px] font-semibold text-action-success">
              {parsedCommand.action}
              {parsedCommand.roll_number ? ` [${parsedCommand.roll_number}]` : ""}
            </span>
          )}
        </div>
      )}

      {parsedCommand && parsedCommand.action !== "UNKNOWN" && (
        <div>
          <button
            type="button"
            onClick={handleConfirm}
            className={operatorButtonClass("primary", "sm", "w-full sm:w-auto")}
          >
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
            Execute voice action
          </button>
        </div>
      )}
    </div>
  );
}

export default VoiceAssistantModal;
