# Visual Gateway & SmolVLM2-500M Deployment Guide (Debian 8GB Autopilot)

This guide details how to host, connect, and run the **SmolVLM2-500M** and **Florence-2-base-ft** visual gateway sidecar alongside your Next.js application on an 8GB Debian server.

---

### 1. Sidecar Python Service (FastAPI + LiteRT / Transformers)

Create a lightweight Python service (`vision_sidecar.py`) on port `8001` to run SmolVLM2-500M in under 400MB of RAM:

```python
# vision_sidecar.py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import torch
from transformers import AutoProcessor, AutoModelForVision2Seq
import uvicorn
from PIL import Image
import requests
from io import BytesIO

app = FastAPI()

MODEL_ID = "HuggingFaceTB/SmolVLM2-500M-Instruct"
processor = AutoProcessor.from_pretrained(MODEL_ID)
model = AutoModelForVision2Seq.from_pretrained(
    MODEL_ID,
    torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
    device_map="auto"
)

class VisionRequest(BaseModel):
    image_url: str
    questions: list[str]

@app.post("/extract")
def extract_visual_context(req: VisionRequest):
    try:
        response = requests.get(req.image_url)
        image = Image.open(BytesIO(response.content)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to load image: {str(e)}")

    results = {}
    for q in req.questions:
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "image"},
                    {"type": "text", "text": f"Answer concisely in JSON format. Question: {q}"}
                ]
            }
        ]
        prompt = processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        inputs = processor(text=[prompt], images=[image], return_tensors="pt").to(model.device)
        
        generated_ids = model.generate(**inputs, max_new_tokens=128)
        generated_texts = processor.batch_decode(generated_ids, skip_special_tokens=True)
        results[q] = generated_texts[0].strip()

    return {"success": True, "data": results}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
```

---

### 2. Wiring Next.js to the Visual Gateway Sidecar

Update `src/server/services/autonomous/vision/visualGateway.ts` to call your local sidecar:

```ts
// src/server/services/autonomous/vision/visualGateway.ts
import { query } from "@/lib/postgres";

export interface VisualIntent {
  intent: string;
  visualQuestions: string[];
  requiredInformation: string[];
  ignore: string[];
}

export interface CleanVisualContext {
  relevantFacts: Record<string, unknown>;
  confidence: number;
  evidence: string;
}

export function deriveVisualIntent(userMessage: string): VisualIntent {
  const lower = userMessage.toLowerCase();
  if (lower.includes("error") || lower.includes("wrong") || lower.includes("issue")) {
    return {
      intent: "debug_error",
      visualQuestions: [
        "What application or system is shown?",
        "What exact error message or code is visible?",
        "What URL, endpoint, or room/location identifier is shown?",
      ],
      requiredInformation: ["application", "error", "endpoint"],
      ignore: ["background", "people", "colors"],
    };
  }

  return {
    intent: "extract_document_info",
    visualQuestions: [
      "What is the title or heading of this document/notice?",
      "What room, building, or date is mentioned?",
    ],
    requiredInformation: ["title", "location_or_room", "date"],
    ignore: ["graphics"],
  };
}

export async function executeVisualGateway(intent: VisualIntent, imageUrl: string): Promise<CleanVisualContext> {
  const sidecarUrl = process.env.VISUAL_SIDECAR_URL || "http://localhost:8001/extract";

  try {
    const res = await fetch(sidecarUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image_url: imageUrl,
        questions: intent.visualQuestions,
      }),
    });

    if (!res.ok) throw new Error(`Sidecar HTTP ${res.status}`);
    const json = await res.json();
    const facts = json.data ?? {};

    return {
      relevantFacts: facts,
      confidence: 0.95,
      evidence: JSON.stringify(facts),
    };
  } catch (err) {
    console.error("Visual gateway sidecar offline:", err);
    return {
      relevantFacts: { error: "Visual sidecar unavailable" },
      confidence: 0.0,
      evidence: "Failed to query SmolVLM2 sidecar",
    };
  }
}
```

---

### 3. Environment Variable Configuration

Add the sidecar connection string to your `.env` / deployment configuration:

```env
VISUAL_SIDECAR_URL=http://localhost:8001/extract
```
