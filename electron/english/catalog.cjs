// Original practice material. Examples are fictional and contain no customer data.
const catalog = {
  packs: [
    { id: "daily", title: "日常基础", description: "建议先学这一组：看中文认词，再试着拼写和照写短句。" },
    { id: "work", title: "工作沟通", description: "熟悉日常词后再学：跟着中文和句型，练习简单的工作表达。" },
    { id: "email", title: "邮件常用词", description: "逐步学习礼貌用语；先写一句，熟悉后再组合成邮件。" },
  ],
  words: [
    { id: "daily-morning", packId: "daily", word: "morning", meaning: "早晨；上午", example: "I study English every morning.", translation: "我每天早晨学习英语。" },
    { id: "daily-ready", packId: "daily", word: "ready", meaning: "准备好的", example: "I am ready for the lesson.", translation: "我准备好上课了。" },
    { id: "daily-learn", packId: "daily", word: "learn", meaning: "学习；学会", example: "I want to learn five new words today.", translation: "我今天想学五个新单词。" },
    { id: "daily-practice", packId: "daily", word: "practice", meaning: "练习（名词；美式英语也作动词）", example: "A little practice helps me remember.", translation: "少量练习能帮助我记忆。" },
    { id: "daily-remember", packId: "daily", word: "remember", meaning: "记得；记住", example: "I remember your name.", translation: "我记得你的名字。" },
    { id: "daily-question", packId: "daily", word: "question", meaning: "问题；疑问", example: "I have a question about this word.", translation: "我对这个单词有一个疑问。" },
    { id: "daily-answer", packId: "daily", word: "answer", meaning: "回答；答案", example: "Please write your answer here.", translation: "请把你的答案写在这里。" },
    { id: "daily-today", packId: "daily", word: "today", meaning: "今天", example: "I have time to read today.", translation: "我今天有时间阅读。" },
    { id: "daily-tomorrow", packId: "daily", word: "tomorrow", meaning: "明天", example: "We can talk tomorrow.", translation: "我们可以明天聊。" },
    { id: "daily-need", packId: "daily", word: "need", meaning: "需要", example: "I need a little more time.", translation: "我需要多一点时间。" },
    { id: "daily-plan", packId: "daily", word: "plan", meaning: "计划", example: "My plan is to read one page a day.", translation: "我的计划是每天读一页。" },
    { id: "daily-help", packId: "daily", word: "help", meaning: "帮助", example: "Could you help me with this sentence?", translation: "你能帮我看一下这个句子吗？" },
    { id: "work-issue", packId: "work", word: "issue", meaning: "问题；待处理事项", example: "We are checking the issue.", translation: "我们正在检查这个问题。" },
    { id: "work-check", packId: "work", word: "check", meaning: "检查；核对", example: "Please check the order number.", translation: "请核对订单编号。" },
    { id: "work-confirm", packId: "work", word: "confirm", meaning: "确认", example: "Could you confirm the meeting time?", translation: "你能确认一下会议时间吗？" },
    { id: "work-update", packId: "work", word: "update", meaning: "更新；最新进展", example: "Here is a quick update on the task.", translation: "下面简要同步一下任务的最新进展。" },
    { id: "work-detail", packId: "work", word: "detail", meaning: "细节；具体信息", example: "One detail is missing from the report.", translation: "报告中缺少一项具体信息。" },
    { id: "work-result", packId: "work", word: "result", meaning: "结果", example: "The test result looks correct.", translation: "测试结果看起来正确。" },
    { id: "work-schedule", packId: "work", word: "schedule", meaning: "日程；安排", example: "Let us review the schedule together.", translation: "让我们一起看一下日程安排。" },
    { id: "work-meeting", packId: "work", word: "meeting", meaning: "会议", example: "The meeting starts at ten.", translation: "会议十点开始。" },
    { id: "work-customer", packId: "work", word: "customer", meaning: "客户", example: "The customer has a new question.", translation: "客户有一个新问题。" },
    { id: "work-request", packId: "work", word: "request", meaning: "请求；申请", example: "We received your request this morning.", translation: "我们今天上午收到了你的请求。" },
    { id: "work-review", packId: "work", word: "review", meaning: "检查；审阅；复习", example: "Please review the notes before the meeting.", translation: "请在开会前查看笔记。" },
    { id: "work-resolve", packId: "work", word: "resolve", meaning: "解决", example: "We need more details to resolve the issue.", translation: "我们需要更多信息来解决这个问题。" },
    { id: "email-attach", packId: "email", word: "attach", meaning: "附上；添加附件", example: "I will attach the report to this email.", translation: "我会把报告作为附件加入这封邮件。" },
    { id: "email-attachment", packId: "email", word: "attachment", meaning: "附件", example: "The attachment contains the meeting notes.", translation: "附件中有会议记录。" },
    { id: "email-reply", packId: "email", word: "reply", meaning: "回复", example: "Thank you for your quick reply.", translation: "谢谢你及时回复。" },
    { id: "email-regards", packId: "email", word: "regards", meaning: "问候；邮件落款用语", example: "Best regards, Alex", translation: "祝好，Alex" },
    { id: "email-appreciate", packId: "email", word: "appreciate", meaning: "感谢；感激", example: "I appreciate your help with this task.", translation: "感谢你帮助处理这项任务。" },
    { id: "email-available", packId: "email", word: "available", meaning: "有空的；可用的", example: "Are you available for a short call?", translation: "你有空简短通话吗？" },
    { id: "email-clarify", packId: "email", word: "clarify", meaning: "澄清；说明清楚", example: "Could you clarify the last point?", translation: "你能再说明一下最后一点吗？" },
    { id: "email-provide", packId: "email", word: "provide", meaning: "提供", example: "Could you provide a screenshot?", translation: "你能提供一张截图吗？" },
    { id: "email-receive", packId: "email", word: "receive", meaning: "收到", example: "Did you receive my previous email?", translation: "你收到我上一封邮件了吗？" },
    { id: "email-apologize", packId: "email", word: "apologize", meaning: "道歉（美式拼写）", example: "I apologize for the late reply.", translation: "很抱歉回复晚了。" },
    { id: "email-further", packId: "email", word: "further", meaning: "进一步的；更多的", example: "Please let me know if you need further details.", translation: "如果你需要更多信息，请告诉我。" },
    { id: "email-patience", packId: "email", word: "patience", meaning: "耐心", example: "Thank you for your patience.", translation: "感谢你的耐心。" },
  ],
  sentences: [
    { id: "sentence-morning", packId: "daily", wordId: "daily-morning", prompt: "用 morning 写一句话，表达你每天早晨学习英语。", example: "I study English every morning.", translation: "我每天早晨学习英语。", tips: ["一般现在时可以描述习惯。", "every morning 前面通常不加介词。"] },
    { id: "sentence-ready", packId: "daily", wordId: "daily-ready", prompt: "用 ready 表达你已经准备好开始练习。", example: "I am ready to start the practice.", translation: "我准备好开始练习了。", tips: ["be ready to 后面接动词原形。", "主语是 I 时使用 am。"] },
    { id: "sentence-need", packId: "daily", wordId: "daily-need", prompt: "用 need 表达你需要多一点时间阅读。", example: "I need a little more time to read.", translation: "我需要多一点时间阅读。", tips: ["need 后面可以接所需的事物。", "to read 可以说明需要时间的用途。"] },
    { id: "sentence-help", packId: "daily", wordId: "daily-help", prompt: "用 help 礼貌地请对方帮助检查一个句子。", example: "Could you help me check this sentence?", translation: "你能帮我检查这个句子吗？", tips: ["Could you... 是常见的礼貌请求。", "help someone do something 表达帮助某人做事。"] },
    { id: "sentence-issue", packId: "work", wordId: "work-issue", prompt: "用 issue 告诉对方：你正在检查这个问题。", example: "I am checking the issue now.", translation: "我现在正在检查这个问题。", tips: ["am/is/are + 动词-ing 表达正在进行的动作。", "已提及的问题可以用 the issue。"] },
    { id: "sentence-confirm", packId: "work", wordId: "work-confirm", prompt: "用 confirm 礼貌地请对方确认会议时间。", example: "Could you confirm the meeting time?", translation: "你能确认一下会议时间吗？", tips: ["Could you 后面接动词原形。", "the meeting time 表达这次会议的时间。"] },
    { id: "sentence-update", packId: "work", wordId: "work-update", prompt: "用 update 写一句引出任务最新进展的话。", example: "Here is a quick update on the task.", translation: "下面简要同步一下任务的最新进展。", tips: ["update 作名词时可表示一次进展同步。", "an update on... 表示关于某事的进展。"] },
    { id: "sentence-request", packId: "work", wordId: "work-request", prompt: "用 request 告诉对方：你已经收到了他的请求。", example: "I have received your request.", translation: "我已经收到了你的请求。", tips: ["have received 表示已经收到。", "也可以根据时间语境使用 I received...。"] },
    { id: "sentence-attachment", packId: "email", wordId: "email-attachment", prompt: "用 attachment 告诉对方：报告在附件里。", example: "You can find the report in the attachment.", translation: "你可以在附件中找到报告。", tips: ["in the attachment 表达在附件中。", "句子应清楚说明附件是什么。"] },
    { id: "sentence-provide", packId: "email", wordId: "email-provide", prompt: "用 provide 礼貌地请求对方提供一张截图。", example: "Could you provide a screenshot of the error?", translation: "你能提供一张错误截图吗？", tips: ["a screenshot 是可数名词的单数形式。", "of the error 说明截图需要展示的内容。"] },
    { id: "sentence-appreciate", packId: "email", wordId: "email-appreciate", prompt: "用 appreciate 感谢对方给予的帮助。", example: "I appreciate your help with this issue.", translation: "感谢你帮助处理这个问题。", tips: ["appreciate 后面直接接感谢的事物。", "your help 是常见且简洁的表达。"] },
    { id: "sentence-further", packId: "email", wordId: "email-further", prompt: "用 further 表达：如果需要更多信息，请告诉我。", example: "Please let me know if you need further information.", translation: "如果你需要更多信息，请告诉我。", tips: ["let me know 表达请告诉我。", "information 通常是不可数名词。"] },
  ],
  emails: [
    { id: "email-request-details", title: "请求补充信息", prompt: "练习场景：对方反馈页面无法打开。写一封简短邮件，感谢反馈，请求错误截图及发生时间，说明收到信息后会继续检查。不要擅自承诺修复时间。", subject: "More details about the page issue", example: "Hi Alex,\n\nThank you for letting me know about the page issue. Could you provide a screenshot of the error and tell me when it happened?\n\nI will review the details and continue checking the issue.\n\nBest regards,\nSam", tips: ["先确认已经收到反馈，再提出具体问题。", "用 Could you... 提出礼貌请求。", "把下一步写清楚，不承诺未确认的完成时间。"] },
    { id: "email-progress-update", title: "同步处理进展", prompt: "练习场景：你已收到信息，并完成初步检查，但还没有确认问题原因。写一封邮件同步已完成的事情和下一步，避免说问题已经解决。", subject: "Update on the reported issue", example: "Hi Alex,\n\nThank you for the details. I have completed the initial check, but I have not confirmed the cause yet.\n\nNext, I will review the test results. I will share another update when I have more information.\n\nThank you for your patience.\n\nBest regards,\nSam", tips: ["区分已经完成的检查和仍未确认的结论。", "用 Next 引出下一步。", "简短表达感谢，避免重复道歉。"] },
    { id: "email-send-attachment", title: "发送附件并请对方检查", prompt: "练习场景：你发送一份虚构会议记录，请对方查看，并告诉你是否需要修改。写出主题、正文和礼貌结尾。", subject: "Meeting notes for your review", example: "Hi Alex,\n\nI have attached the notes from our meeting. Could you review them and let me know if any changes are needed?\n\nThank you for your help.\n\nBest regards,\nSam", tips: ["说明附件的内容。", "明确对方需要做什么。", "真实发送邮件前记得检查附件是否已经添加。"] },
    { id: "email-arrange-call", title: "询问沟通时间", prompt: "练习场景：你想约一次简短通话，进一步了解问题。询问对方明天是否有空，并请他提供合适时间及所在时区，不替对方确定时间。", subject: "A short call to discuss the issue", example: "Hi Alex,\n\nCould we arrange a short call to discuss the issue? Are you available tomorrow? Please let me know a suitable time and your time zone.\n\nThank you. I look forward to your reply.\n\nBest regards,\nSam", tips: ["说明通话目的。", "跨地区沟通要确认时区。", "询问可用时间，不把建议写成已确定安排。"] },
  ],
};
for (const item of catalog.sentences) item.word = catalog.words.find(word => word.id === item.wordId).word;

const scaffolds = {
  "sentence-morning": {
    chinese: "我每天早晨学习英语。",
    pattern: "I study ___ every morning.",
    chunks: [{ text: "I study", meaning: "我学习" }, { text: "English", meaning: "英语" }, { text: "every morning.", meaning: "每天早晨" }],
    task: "先把 English（英语）填进空白，照写整句。熟悉后只把 English 换成 math（数学），其余不变。",
  },
  "sentence-ready": {
    chinese: "我准备好开始练习了。",
    pattern: "I am ready to ___.",
    chunks: [{ text: "I am ready", meaning: "我准备好了" }, { text: "to start", meaning: "开始做某事" }, { text: "the practice.", meaning: "这次练习" }],
    task: "先在空白填 start（开始），写出一个短句。愿意多写时，再把 start 换成 start the practice（开始练习）。",
  },
  "sentence-need": {
    chinese: "我需要多一点时间阅读。",
    pattern: "I need a little more time to ___.",
    chunks: [{ text: "I need", meaning: "我需要" }, { text: "a little more time", meaning: "多一点时间" }, { text: "to read.", meaning: "用于阅读" }],
    task: "先填 read（阅读），照写整句。之后只把 read 换成 study（学习），表达需要多一点时间学习。",
  },
  "sentence-help": {
    chinese: "你能帮我检查这个句子吗？",
    pattern: "Could you help me check this ___?",
    chunks: [{ text: "Could you", meaning: "你能……吗（礼貌询问）" }, { text: "help me", meaning: "帮助我" }, { text: "check this sentence?", meaning: "检查这个句子" }],
    task: "先填 sentence（句子）。会写后只把 sentence 换成 report（报告），就变成请对方帮忙检查报告。",
  },
  "sentence-issue": {
    chinese: "我现在正在检查这个问题。",
    pattern: "I am checking the ___ now.",
    chunks: [{ text: "I am checking", meaning: "我正在检查" }, { text: "the issue", meaning: "这个问题" }, { text: "now.", meaning: "现在" }],
    task: "先填 issue（问题），照写整句。熟悉后只把 issue 换成 report（报告），其余不变。",
  },
  "sentence-confirm": {
    chinese: "你能确认一下会议时间吗？",
    pattern: "Could you confirm the meeting ___?",
    chunks: [{ text: "Could you", meaning: "你能……吗（礼貌询问）" }, { text: "confirm", meaning: "确认" }, { text: "the meeting time?", meaning: "这次会议的时间" }],
    task: "先填 time（时间），照写问句。之后只把 time 换成 date（日期），练习确认会议日期。",
  },
  "sentence-update": {
    chinese: "下面简要同步一下任务的最新进展。",
    pattern: "Here is a quick update on the ___.",
    chunks: [{ text: "Here is", meaning: "这里是；下面是" }, { text: "a quick update", meaning: "一次简短的进展同步" }, { text: "on the task.", meaning: "关于这项任务" }],
    task: "先填 task（任务），照写整句。熟悉后只把 task 换成 issue（问题），用来引出问题处理进展。",
  },
  "sentence-request": {
    chinese: "我已经收到了你的请求。",
    pattern: "I have received your ___.",
    chunks: [{ text: "I have received", meaning: "我已经收到" }, { text: "your request.", meaning: "你的请求" }],
    task: "先填 request（请求），照写整句。之后只把 request 换成 email（邮件），表达已经收到邮件。",
  },
  "sentence-attachment": {
    chinese: "你可以在附件中找到报告。",
    pattern: "You can find the ___ in the attachment.",
    chunks: [{ text: "You can find", meaning: "你可以找到" }, { text: "the report", meaning: "这份报告" }, { text: "in the attachment.", meaning: "在附件中" }],
    task: "先填 report（报告），照写整句。熟悉后只把 report 换成 form（表格），表达表格在附件里。",
  },
  "sentence-provide": {
    chinese: "你能提供一张错误截图吗？",
    pattern: "Could you provide a ___?",
    chunks: [{ text: "Could you", meaning: "你能……吗（礼貌询问）" }, { text: "provide", meaning: "提供" }, { text: "a screenshot", meaning: "一张截图" }, { text: "of the error?", meaning: "展示这个错误的" }],
    task: "先填 screenshot（截图），只写这个短问句就可以。熟悉后再在截图后加上 of the error（展示这个错误的）。",
  },
  "sentence-appreciate": {
    chinese: "感谢你帮助处理这个问题。",
    pattern: "I appreciate your help with this ___.",
    chunks: [{ text: "I appreciate", meaning: "我感谢；我感激" }, { text: "your help", meaning: "你的帮助" }, { text: "with this issue.", meaning: "在处理这个问题上" }],
    task: "先填 issue（问题），照写整句。之后只把 issue 换成 task（任务），表达感谢对方帮助处理任务。",
  },
  "sentence-further": {
    chinese: "如果你需要更多信息，请告诉我。",
    pattern: "Please let me know if you need further ___.",
    chunks: [{ text: "Please let me know", meaning: "请告诉我" }, { text: "if you need", meaning: "如果你需要" }, { text: "further information.", meaning: "更多信息" }],
    task: "先填 information（信息），照写整句。熟悉后只把 information 换成 help（帮助），练习主动提供帮助。",
  },
  "email-request-details": {
    chinese: "你能提供一张错误截图，并告诉我发生时间吗？",
    pattern: "Could you provide a ___?",
    chunks: [{ text: "Could you provide", meaning: "你能提供……吗" }, { text: "a screenshot of the error", meaning: "一张错误截图" }, { text: "and tell me", meaning: "并告诉我" }, { text: "when it happened?", meaning: "它是在什么时候发生的" }],
    task: "先只写一句：把 screenshot（截图）填进句型，礼貌地请求截图。暂时不用写完整邮件；熟悉后再照着分段补上发生时间的提问。",
  },
  "email-progress-update": {
    chinese: "感谢你提供这些信息。",
    pattern: "Thank you for the ___.",
    chunks: [{ text: "Thank you", meaning: "谢谢你" }, { text: "for the details.", meaning: "提供这些具体信息" }],
    task: "先填 details（具体信息），只写这一句。熟悉后只把 details 换成 update（最新进展）。完整的进展邮件留到以后再练。",
  },
  "email-send-attachment": {
    chinese: "我已附上我们的会议记录。",
    pattern: "I have attached the ___.",
    chunks: [{ text: "I have attached", meaning: "我已附上" }, { text: "the notes", meaning: "这些记录" }, { text: "from our meeting.", meaning: "来自我们的会议" }],
    task: "先填 report（报告），只练习一句“我已附上报告”。熟悉后再换成 notes（记录）；现在不用写主题、称呼或结尾。",
  },
  "email-arrange-call": {
    chinese: "你明天有空吗？",
    pattern: "Are you available ___?",
    chunks: [{ text: "Are you available", meaning: "你有空吗" }, { text: "tomorrow?", meaning: "明天" }],
    task: "先填 tomorrow（明天），照写这个问句。之后只把 tomorrow 换成 today（今天）；先学会询问有空的时间，不用马上写整封邮件。",
  },
};
for (const item of [...catalog.sentences, ...catalog.emails]) item.scaffold = scaffolds[item.id];

function freeze(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
freeze(catalog);
const exercises = new Map([
  ...catalog.words.map(item => [`spelling:${item.id}`, item]),
  ...catalog.sentences.map(item => [`sentence:${item.id}`, item]),
  ...catalog.emails.map(item => [`email:${item.id}`, item]),
]);
function validateExercise(kind, id) {
  if (typeof kind !== "string" || typeof id !== "string" || id.length > 100) throw new Error("练习位置无效");
  const exercise = exercises.get(`${kind}:${id}`);
  if (!exercise) throw new Error("练习位置无效");
  return exercise;
}

module.exports = { catalog, validateExercise };
