import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const { message } = await request.json();

  if (!message || typeof message !== "string") {
    return NextResponse.json(
      { error: "Message is required" },
      { status: 400 }
    );
  }

  // Placeholder response — replace with actual LLM integration
  return NextResponse.json({
    response: `You asked: "${message}". Legal chat integration coming soon.`,
    timestamp: new Date().toISOString(),
  });
}
