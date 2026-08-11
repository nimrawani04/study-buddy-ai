import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import { z } from "zod";
const apiKey = process.env.LOVABLE_API_KEY!;
const lovable = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" } });
const r = streamText({ model: lovable.responses("openai/gpt-5.6-sol"), prompt: "Give 2 flashcards on IoT gateways.", output: Output.object({ schema: z.object({ cards: z.array(z.object({ front: z.string(), back: z.string(), topic: z.string() })) }) }), providerOptions: { openai: { store: false } } });
try { console.log(JSON.stringify(await r.output).slice(0,500)); } catch(e:any){ console.log("ERR", e?.message, e?.responseBody, e?.cause?.message); }
