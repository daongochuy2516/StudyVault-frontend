import type { onboarding as vi } from '../vi/onboarding';
import type { EnPart, SameAsVi } from './types';

export const onboarding = {
  'onboarding.nav': 'Your AI',
  'onboarding.title': 'Onboard your AI agent',
  'onboarding.intro':
    'Use the AI assistant you already have, as long as it can read attached files: pick a task, the site writes the prompt, you send it to your AI with your material and bring the result back to StudyVault. No API key needed.',

  'onboarding.step.goal': '1. Pick a task',
  'onboarding.step.options': '2. Options',
  'onboarding.step.prompt': '3. Copy the prompt and send it to your AI',
  'onboarding.step.next': '4. Bring the result back to StudyVault',

  'onboarding.group.quiz': 'Quiz (multiple-choice questions)',
  'onboarding.group.lesson': 'Lesson (Markdown reading)',
  'onboarding.group.pdf': 'PDF exams and PDF files',

  'onboarding.goal.quiz-extract': 'Extract existing questions',
  'onboarding.goal.quiz-extract.body':
    'Your material already has multiple-choice questions (outline, past exam): the AI copies them into a quiz and keeps the given answers.',
  'onboarding.goal.quiz-generate': 'Write new questions',
  'onboarding.goal.quiz-generate.body':
    'Your material is a lecture, slides or a textbook: the AI writes multiple-choice questions with the count and difficulty you choose.',
  'onboarding.goal.quiz-solve': 'Solve a multiple-choice exam',
  'onboarding.goal.quiz-solve.body':
    'You have an exam without answers: the AI solves each question and flags the ones it is unsure about.',
  'onboarding.goal.lesson-convert': 'Turn material into a lesson',
  'onboarding.goal.lesson-convert.body':
    'A lecture or textbook becomes a reading with a table of contents, formulas, tables and self-check questions.',
  'onboarding.goal.lesson-solve-exam': 'Solve a written exam as a lesson',
  'onboarding.goal.lesson-solve-exam.body':
    'Written exams and tests: the AI writes a worked solution for each question as one lesson.',
  'onboarding.goal.paper-key': 'Answer key for a PDF exam',
  'onboarding.goal.paper-key.body':
    'You already have an exam as a PDF: the AI only builds the answer key by question number. Learners answer on the PDF itself and the server grades.',
  'onboarding.goal.pdf-reading': 'Create a PDF to read',
  'onboarding.goal.pdf-reading.body':
    'The AI creates a PDF reading from your material; you upload it as a PDF item.',
  'onboarding.goal.pdf-exam': 'Create a PDF exam with answers',
  'onboarding.goal.pdf-exam.body':
    'The AI writes a multiple-choice exam as a PDF and sends its answer key; you import both in the PDF exam importer.',
  'onboarding.goal.pick': 'Pick a task above to build the prompt.',

  'onboarding.output.svqf': 'Your AI returns JSON (SVQF)',
  'onboarding.output.svlf': 'Your AI returns Markdown (SVLF)',
  'onboarding.output.svaf': 'Your AI returns answer-key JSON (SVAF)',
  'onboarding.output.pdf': 'Your AI returns a PDF file',

  'onboarding.prompt.label': 'Prompt (read-only)',
  'onboarding.prompt.copy': 'Copy prompt',
  'onboarding.prompt.download': 'Download prompt (.md)',
  'onboarding.prompt.downloadFailed': 'The browser blocked the download.',
  'onboarding.prompt.chars': '{count|# character|# characters}',
  'onboarding.prompt.overrideSkipped':
    'The admin’s edited template makes the prompt too long, so this page uses the original template.',

  'onboarding.guide.title': 'Send it to your AI',
  'onboarding.guide.1': 'Open the AI assistant you use and start a new chat.',
  'onboarding.guide.2': 'Attach your material: {attach}',
  'onboarding.guide.3': 'Paste the copied prompt into the chat box and send it.',
  'onboarding.guide.4':
    'Long results come in batches: reply “tiếp” (next) to get the next one, and copy every reply in full.',

  'onboarding.tips.title': 'Tips for each AI',
  'onboarding.tips.any':
    'Any AI works if it can read attachments. For long exams with many formulas, pick the strongest model you have.',
  'onboarding.tips.claude':
    'Claude: attach with the + button. For Claude to create a PDF, turn on file creation / code execution in its settings.',
  'onboarding.tips.chatgpt':
    'ChatGPT: attach with the + button. ChatGPT creates PDFs with its Python tool and sends a download link.',
  'onboarding.tips.gemini':
    'Gemini: attach with the + button. If Gemini cannot send a PDF, use the alternative task this page suggests.',
  'onboarding.tips.long':
    'Reply cut off midway: send “tiếp”. The AI forgets the format after a few batches: paste the prompt again in a new chat.',

  'onboarding.reuse.title': 'For regular use',
  'onboarding.reuse.body':
    'Don’t want to paste the prompt every time? Put the shared instructions file into the instructions of a Project / Gem / GPT, or install the Claude Skill. Then just attach your material and type a short request.',

  'onboarding.next.wizard':
    'Copy your AI’s reply (every batch), then paste it into the importer to check and save.',
  'onboarding.next.wizardCta': 'Paste the result into the importer',
  'onboarding.next.paper':
    'Open the PDF exam importer: choose the exam PDF, paste the answer key your AI returned, check and save.',
  'onboarding.next.paperExam':
    'Download the PDF your AI created. In the PDF exam importer, choose that file and paste the answer key (JSON block) sent with it.',
  'onboarding.next.paperCta': 'Open the PDF exam importer',
  'onboarding.next.pdfItem':
    'Download the PDF your AI created, then add a PDF item in a space: Items tab → Add item → PDF.',
  'onboarding.next.space': 'Space',
  'onboarding.next.pickSpace': 'Choose a space',
  'onboarding.next.pdfItemCta': 'Open the space’s items',
  'onboarding.next.allSpaces': 'Open the list of spaces',

  'onboarding.fallback.title': 'Your AI replied “KHÔNG TẠO ĐƯỢC PDF”?',
  'onboarding.fallback.body':
    'Your AI cannot create files. Use “{goal}” instead: the same content, imported straight into the site.',
  'onboarding.fallback.cta': 'Switch to “{goal}”',

  'onboarding.choices.title': 'What do you have?',
  'onboarding.choices.paste': 'I already have JSON / Markdown',
  'onboarding.choices.pasteBody':
    'Your AI already returned SVQF or SVLF: paste it straight in to check and save.',
  'onboarding.choices.pdf': 'Upload a PDF to read',
  'onboarding.choices.pdfBody':
    'Just want to post a PDF for learners to read: add a PDF item in a space (Items tab → Add item → PDF).',
  'onboarding.choices.paper': 'PDF exam + answer key',
  'onboarding.choices.paperBody':
    'Learners answer on the PDF itself and the site grades with the answer key.',
  'onboarding.choices.agentHint': 'Using another AI, or want the AI to create a PDF?',
  'onboarding.choices.agentLink': 'Open Onboard your AI agent',

  'onboarding.link.staleDraft':
    'The importer still holds an older draft ({n} pasted batches), so it did not switch to the “{template}” template. Save that draft, or press “Clear draft” and pick the template.',

  'onboarding.wizard.preamble':
    'The prompt starts with shared instructions so any AI returns the right format.',

  'onboarding.home.title': 'Use your own AI',
  'onboarding.home.body':
    'Build prompts for any AI assistant: extract or write quizzes, turn material into lessons, build answer keys for PDF exams, create PDF files.',
  'onboarding.home.cta': 'Open Onboard your AI agent',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['onboarding.prompt.copy'];
