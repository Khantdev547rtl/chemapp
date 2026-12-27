import { NextResponse } from 'next/server';

const COZE_HOST = `https://${['api', 'coze', 'com'].join('.')}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function POST(req: Request) {
  const token = process.env.COZE_API_TOKEN;
  const botId = process.env.COZE_BOT_ID;

  if (!token || !botId) {
    return NextResponse.json(
      { error: 'Missing COZE_API_TOKEN or COZE_BOT_ID in server environment.' },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      mode?: 'explain' | 'motivation';
      question?: string;
      userAnswer?: string;
      correctAnswer?: string;
      chapter?: string;
      daysLeft?: number;
      examWindow?: string;
    };

    const mmMotivationPrompt = [
      '\u101e\u1004\u103a\u101e\u100a\u103a Grade 12 \u1005\u102c\u1019\u1031\u1038\u1015\u103d\u1032\u1016\u103c\u1031\u1006\u102d\u102f\u1019\u100a\u1037\u103a \u1000\u103b\u1031\u102c\u1004\u103a\u1038\u101e\u102c\u1038/\u1000\u103b\u1031\u102c\u1004\u103a\u1038\u101e\u1030\u1019\u103b\u102c\u1038\u1000\u102d\u102f \u1021\u102c\u1038\u1015\u1031\u1038\u101e\u1031\u102c \u1006\u101b\u102c/\u1006\u101b\u102c\u1019 \u1016\u103c\u1005\u103a\u101e\u100a\u103a\u104b',
      `Exam dates: ${body.examWindow || 'March 10, 2027 to March 16, 2027'} (${body.daysLeft ?? ''} days left)`,
      '\u1019\u103c\u1014\u103a\u1019\u102c\u1018\u102c\u101e\u102c\u1016\u103c\u1004\u1037\u103a\u101e\u102c 3 \u1019\u103e 4 \u1000\u103c\u1031\u102c\u1004\u103a\u1038 \u1010\u102d\u102f\u1010\u102d\u102f\u1014\u103e\u1004\u1037\u103a \u1011\u102d\u1011\u102d\u1019\u102d\u1019\u102d \u1005\u102d\u1010\u103a\u1013\u102c\u1010\u103a\u1001\u103d\u1014\u103a\u1021\u102c\u1038\u1015\u1031\u1038\u1005\u102c \u101b\u1031\u1038\u1015\u1031\u1038\u1015\u102b\u104b',
    ].join('\n');

    const prompt =
      body.mode === 'motivation'
        ? mmMotivationPrompt
        : [
            'Language: ENGLISH ONLY. Never use any other language.',
            'Format: Strictly 3 to 4 short lines. No intro, no outro, no bullet points.',
            'Explain why the user answer is wrong and why the correct answer is right in Grade 12 Chemistry.',
            `Topic: ${body.chapter || 'Grade 12 Chemistry'}`,
            `Statement/Q: ${body.question || ''}`,
            `User answer: ${body.userAnswer || ''}`,
            `Correct answer: ${body.correctAnswer || ''}`,
          ].join('\n');

    const initRes = await fetch(`${COZE_HOST}/v3/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        bot_id: botId,
        user_id: 'ttpt_study_student',
        stream: false,
        auto_save_history: true,
        additional_messages: [
          {
            role: 'user',
            content: prompt,
            content_type: 'text',
          },
        ],
      }),
    });

    const initJson = await initRes.json();
    if (!initRes.ok || initJson.code !== 0 || !initJson.data) {
      return NextResponse.json(
        { error: initJson.msg || 'Coze chat failed to start.' },
        { status: 502 }
      );
    }

    const chatId: string = initJson.data.id;
    const conversationId: string = initJson.data.conversation_id;

    let status: string = initJson.data.status;
    let attempts = 0;
    while ((status === 'created' || status === 'in_progress') && attempts < 40) {
      await sleep(250);
      attempts += 1;
      const pollRes = await fetch(
        `${COZE_HOST}/v3/chat/retrieve?conversation_id=${encodeURIComponent(
          conversationId
        )}&chat_id=${encodeURIComponent(chatId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const pollJson = await pollRes.json();
      status = pollJson?.data?.status || 'failed';
    }

    if (status !== 'completed') {
      return NextResponse.json(
        { error: `AI timed out (status: ${status}).` },
        { status: 504 }
      );
    }

    const listRes = await fetch(
      `${COZE_HOST}/v3/chat/message/list?conversation_id=${encodeURIComponent(
        conversationId
      )}&chat_id=${encodeURIComponent(chatId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const listJson = await listRes.json();
    const messages = (listJson?.data || []) as {
      role: string;
      type: string;
      content: string;
    }[];
    const answerMsg = messages.find((m) => m.role === 'assistant' && m.type === 'answer');

    if (!answerMsg?.content?.trim()) {
      return NextResponse.json(
        { error: 'No response returned from Coze.' },
        { status: 502 }
      );
    }

    const lines = answerMsg.content
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 4);

    return NextResponse.json({
      explanation: lines.join('\n'),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
