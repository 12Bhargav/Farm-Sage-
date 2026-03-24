import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY
  
  console.log("API Key exists:", !!apiKey)
  
  if (!apiKey || apiKey === "your_openrouter_api_key_here") {
    console.error("API Key validation failed - returning 500 error")
    return NextResponse.json({ error: "OpenRouter API key not configured." }, { status: 500 })
  }

  const { messages, language, weatherContext, image } = await req.json()

  console.log("Request received - Has image:", !!image, "Messages count:", messages.length)

  // If image is provided, focus on image analysis
  if (image) {
    const imageBase64 = image.startsWith('data:') ? image.split(',')[1] : image
    const imageMediaType = image.includes('png') ? 'image/png' : 'image/jpeg'
    
    console.log("Processing image - Type:", imageMediaType, "Size:", imageBase64.length)

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 30000) // 30 second timeout

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://farm-sage.app",
          "X-Title": "Farm Sage AI Assistant",
        },
        body: JSON.stringify({
          model: "google/gemini-2.0-flash-001",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: imageMediaType,
                    data: imageBase64,
                  },
                },
                {
                  type: "text",
                  text: `You are Farm Sage, an agricultural expert. Analyze this leaf image BRIEFLY.

Return ONLY in this exact format (each on new line):
Disease: [name]
Confidence: [percentage]%
Suggestions: [1-2 short treatment tips]

No extra text, no markdown, just these three lines.`,
                },
              ],
            },
          ],
          max_tokens: 150,
        }),
      })

      clearTimeout(timeout)

      if (!response.ok) {
        const err = await response.text()
        console.error("OpenRouter error:", err)
        return NextResponse.json({ error: `OpenRouter error: ${err}` }, { status: response.status })
      }

      const data = await response.json()
      const reply = data.choices?.[0]?.message?.content ?? "Sorry, I couldn't analyze the image."
      console.log("Image analysis response received")
      return NextResponse.json({ reply })
    } catch (error) {
      console.error("Image analysis error:", error)
      const errorMsg = error instanceof Error ? error.message : String(error)
      return NextResponse.json({ 
        error: `Failed to analyze image: ${errorMsg}. Please try again or contact support.` 
      }, { status: 500 })
    }
  }

  // Regular chat without image
  const systemPrompt = `You are Farm Sage, an expert AI agricultural assistant dedicated to helping farmers.
Your expertise covers:
- Crop disease identification and treatment
- Weather-based farming advice
- Pest and weed control
- Fertilizer and irrigation recommendations
- Soil health and crop rotation
- Harvest timing and post-harvest care
- Local farming best practices

Current environmental conditions at the farmer's location:
${weatherContext.location ? `Location: ${weatherContext.location}` : ""}
${weatherContext.temperature !== null ? `Temperature: ${weatherContext.temperature}°C` : ""}
${weatherContext.humidity !== null ? `Humidity: ${weatherContext.humidity}%` : ""}
${weatherContext.rainfall !== null ? `Recent Rainfall: ${weatherContext.rainfall}mm` : ""}

Always give practical, actionable advice tailored to these conditions.
Respond in ${language}. Keep responses concise and easy to understand for farmers.`

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://farm-sage.app",
      "X-Title": "Farm Sage AI Assistant",
    },
    body: JSON.stringify({
      model: "google/gemini-2.0-flash-001",
      messages: [
        { role: "system", content: systemPrompt },
        ...messages,
      ],
      max_tokens: 512,
    }),
  })

  if (!response.ok) {
    const err = await response.text()
    return NextResponse.json({ error: `OpenRouter error: ${err}` }, { status: response.status })
  }

  const data = await response.json()
  const reply = data.choices?.[0]?.message?.content ?? "Sorry, I couldn't generate a response."
  return NextResponse.json({ reply })
}
