import { NextResponse } from 'next/server';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function POST(req: Request) {
  const token = process.env.COZE_API_TOKEN;
  const botId = process.env.COZE_BOT_ID;
  const baseUrl = (process.env.COZE_BASE_URL || 'https://api.coze.com').replace(/\/$/, '');

  if (!token || !botId) {
    return NextResponse.json(
      { error: 'COZE_API_TOKEN သို့မဟုတ် COZE_BOT_ID မထည့်ရသေးပါ။' },
      { status: 500 }
    );
  }

  try {
    const { question, userAnswer, correctAnswer, chapter } = (await req.json()) as {
      question: string;
      userAnswer: string;
      correctAnswer: string;
      chapter?: string;
    };

    const prompt = [
      `Subject: Grade 12 Chemistry${chapter ? ` (${chapter})` : ''}`,
      `Question: ${question}`,
      `Student's wrong answer: ${userAnswer}`,
      `Correct answer: ${correctAnswer}`,
      `ကျောင်းသားရဲ့ အဖြေ ဘာကြောင့် မှားလဲ၊ အဖြေမှန်က ဘာကြောင့် မှန်လဲဆိုတာကို မြန်မာလို တိုတိုနဲ့ ရှင်းရှင်းလင်းလင်း (2-4 ကြောင်း) ရှင်းပြပေးပါ။`,
    ].join('\n');

    const initRes = await fetch(`${baseUrl}/v3/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        bot_id: botId,
        user_id: 'chem_quiz_student',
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
    if (!initRes.ok || initJson.code !== 0) {
      return NextResponse.json(
        { error: initJson.msg || 'Coze chat စတင်၍ မရပါ။' },
        { status: 502 }
      );
    }

    const chatId: string = initJson.data.id;
    const conversationId: string = initJson.data.conversation_id;

    let status: string = initJson.data.status;
    let attempts = 0;
    while ((status === 'created' || status === 'in_progress') && attempts < 15) {
      await sleep(1000);
      attempts += 1;
      const pollRes = await fetch(
        `${baseUrl}/v3/chat/retrieve?conversation_id=${encodeURIComponent(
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
        { error: `Coze AI အဖြေ မပြီးဆုံးသေးပါ (status: ${status})။` },
        { status: 504 }
      );
    }

    const listRes = await fetch(
      `${baseUrl}/v3/chat/message/list?conversation_id=${encodeURIComponent(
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

    return NextResponse.json({
      explanation: answerMsg?.content || 'Coze AI ဆီမှ ရှင်းလင်းချက် မရရှိပါ။',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
