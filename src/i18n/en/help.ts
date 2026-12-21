import type { help as vi } from '../vi/help';
import type { EnPart } from './types';

export const help = {
  'menu.help': 'Help',
  'help.title': 'Help',
  'help.intro':
    'How to use StudyVault. The “Import with AI” section is for admins who want to turn materials into quizzes.',
  'help.toc': 'Contents',

  'help.import.title': 'Import with AI',
  'help.shotAlt': 'Screenshot of the wizard at the "{step}" step',
  'help.import.intro':
    'Turn any material (a PDF syllabus, a photo of a test, a Word file, slides) into a quiz without typing: the site writes the prompt, you send it to Claude with the material, then paste the reply back into the site to check and save it. No API key needed: it uses the Claude plan you already have.',
  'help.import.adminOnly':
    'Only admins and editors can open the wizard (Admin → Import with AI), and only to import into spaces they can edit.',
  'help.import.open': 'Open the Import with AI wizard',
  'help.import.step1Title': 'Choose a template',
  'help.import.step1Body':
    '“Trích câu hỏi có sẵn” (extract existing questions) when the material already has questions; “Soạn câu hỏi mới” (write new questions) when it is a lecture; “Giải đề trắc nghiệm” (solve a test) when there is a test but no answers. Template names stay in Vietnamese. Click “See an example result” to see what Claude will return.',
  'help.import.step2Title': 'Options',
  'help.import.step2Body':
    'Choose the language, how to split sections, questions per batch… The defaults suit most materials.',
  'help.import.step3Title': 'Copy the prompt and send it to Claude',
  'help.import.step3Body':
    'Click “Copy prompt” and “Open Claude”, attach the material, paste the prompt and send. For long materials Claude replies in several batches and stops after each one: type “tiếp” (continue) to get the next batch.',
  'help.import.step4Title': 'Paste the result',
  'help.import.step4Body':
    'Copy the whole reply from Claude, paste it into the large box and click “Add batch”. Paste each batch separately; if a batch is broken, delete it and paste it again.',
  'help.import.step5Title': 'Check',
  'help.import.step5Body':
    'Each question is marked OK, warning or error. Click “Edit” to fix it right on the site, “Auto-fix” to strip “A.” prefixes and lock option order, or “Create fix prompt” to have Claude fix it: paste the reply in step 4 and the fixed questions replace the broken ones. Choose a target quiz to see which questions duplicate existing ones.',
  'help.import.step6Title': 'Preview',
  'help.import.step6Body': 'Try it as a learner in practice mode. Nothing is saved yet.',
  'help.import.step7Title': 'Save',
  'help.import.step7Body':
    'Choose an existing quiz or create a new one in a space, then choose how to save (Append / Replace matching sections / Replace whole quiz). Replacing data asks you to type the quiz slug to confirm. After saving, the site opens the quiz editor.',

  'help.project.title': 'Use a Claude Project (no copying the prompt each time)',
  'help.project.intro':
    'If you import often, create a Project on claude.ai that already holds the StudyVault format spec.',
  'help.project.step1':
    'Click “Download Claude Project instructions” below to download studyvault-claude-instructions.md.',
  'help.project.step2':
    'On claude.ai, open Projects → Create project and give it a name (for example “StudyVault”).',
  'help.project.step3':
    'In the Project, open Instructions (the Project instructions) and paste the whole content of the downloaded file.',
  'help.project.step4':
    'From now on, open a chat in the Project, attach the material and type a short request: “trích quiz” (extract a quiz), “soạn 30 câu về chương 2” (write 30 questions on chapter 2), “giải đề” (solve the test). Paste the reply into step 4 of the wizard (you can skip steps 1–3).',
  'help.project.update':
    'When the site updates the format, download the file again and replace the Instructions.',

  'help.errors.title': 'Common errors',
  'help.errors.intro':
    'Errors (codes starting with E_) must be fixed before saving. The fastest way is usually “Create fix prompt” and sending it to Claude.',
  'help.error.E_JSON': 'The reply is not valid JSON',
  'help.errorFix.E_JSON':
    'Usually the reply was cut off (too long) or not copied in full. Copy the whole reply again; if Claude stopped midway, type “tiếp” (continue) and paste the rest as a new batch.',
  'help.error.E_FORMAT': 'Not in SVQF format',
  'help.errorFix.E_FORMAT':
    'Missing “format”: “studyvault.quiz” or “version”: 1. The wrong prompt may have been sent, or Claude replied in another format: send a fix prompt.',
  'help.error.E_REQUIRED': 'Missing required field',
  'help.errorFix.E_REQUIRED':
    'A question is missing its stem (“stem”) or answer (“answer”), or a section has no title or no questions. Fix it in place, or send a fix prompt.',
  'help.error.E_INVALID': 'Invalid value',
  'help.errorFix.E_INVALID':
    'For example an unknown question type, a “difficulty” outside 1–3, or a question number that is not an integer. Fix it in place.',
  'help.error.E_OPTIONS_COUNT': 'Invalid number of options',
  'help.errorFix.E_OPTIONS_COUNT':
    'Single and multiple choice questions need 2 to 10 options. Usually Claude merged two questions into one or skipped an option.',
  'help.error.E_ANSWER_RANGE': 'Answer is not one of the options',
  'help.errorFix.E_ANSWER_RANGE':
    'For example the answer is “E” but there are only 4 options. Check against the material, then pick the right answer in the editor.',
  'help.error.E_ANSWER_TYPE': 'Answer has the wrong type',
  'help.errorFix.E_ANSWER_TYPE':
    'A single choice question needs one letter, a multiple choice question needs a list of letters, and a true/false question needs true/false. Change the question type or the answer in the editor.',
  'help.error.E_EMPTY': 'Empty content',
  'help.errorFix.E_EMPTY': 'The stem or an option is empty. Fill it in or delete the extra option.',
  'help.error.E_LIMIT': 'Over the limit',
  'help.errorFix.E_LIMIT':
    'The content is too long, or the import has more than 2000 questions / 50 sections. Shorten it, or split the material and import it in several runs.',

  'help.warnings.title': 'Warnings (you can still save)',
  'help.warning.W_PREFIX':
    'Options still start with “A.” or “B)”. Click “Auto-fix” to remove them.',
  'help.warning.W_LOCK_SUGGEST':
    'Some options read like “All of the above” or “Both A and B”: lock the option order. “Auto-fix” turns it on for you.',
  'help.warning.W_NUMBER_GAP':
    'Question numbers skip (a question may be missing) or repeat. Repeated numbers make saving fail: “Auto-fix” removes the number from the duplicates so the site numbers them itself.',
  'help.warning.W_LOW_CONFIDENCE':
    'Claude is not sure of the answer (the material does not say, the text is blurry…). Review it; the question keeps the “AI unsure” flag in the quiz editor until you clear it.',
  'help.warning.W_DUP_STEM':
    'The stem duplicates another question in the import or in the target quiz. Delete the extra one, or keep it if intended.',
  'help.warning.W_ANSWER_SKEW':
    'Correct answers cluster on one letter. For questions Claude wrote itself, have Claude shuffle the options with a fix prompt (turn on “Include warnings”).',

  // Dữ liệu của bạn (P5-10c, D-20)
  'help.agent.title': 'Use your own AI',
  'help.agent.intro':
    'Admin → Your AI builds prompts for any AI assistant that can read attached files. No API key needed; your material goes only to the AI you choose, the site never reads it.',
  'help.agent.step1':
    'Pick a task: extract, write or solve a quiz, turn material into a lesson, build an answer key for a PDF exam, or create a PDF file.',
  'help.agent.step2':
    'Adjust the options and click “Copy prompt” (or download the prompt as a .md file).',
  'help.agent.step3':
    'Open your AI, attach your material, paste the prompt and send it. Long results come in batches: reply “tiếp” (next) to get the next one.',
  'help.agent.step4':
    'Bring the result back: paste JSON / Markdown into Import with AI, paste an answer key into the PDF exam importer, upload a PDF file as a PDF item.',
  'help.agent.pdf':
    'If your AI cannot create files it replies with the single line “KHÔNG TẠO ĐƯỢC PDF”; the page then suggests an alternative that imports straight into the site (a lesson or a quiz).',
  'help.agent.preamble':
    'Every prompt (on the Your AI page and in the wizard’s Copy prompt step) starts with shared instructions: read all the material, invent nothing, return the exact format. Prompts built on the Your AI page always stay under 24,000 characters so they fit in a chat box.',
  'help.agent.open': 'Open Your AI',

  'help.data.title': 'Your data',
  'help.data.guest':
    'Not signed in: wrong answers and preferences are stored only in this browser and never sent to the server. Server-graded exams are the exception: they are sent for grading and the results are deleted after 12 hours; guests can take up to 10 such exams per day on one network.',
  'help.data.account':
    'Signed in: attempts, wrong answers, flagged questions and reading position are stored on the server so you can see them on any device.',
  'help.data.admin': 'Admins can see each person’s attempt history to follow their progress.',
  'help.data.delete':
    'Delete it on the My progress page. Deleting your account erases all your progress.',
  'help.data.openMe': 'Open My progress',
} satisfies EnPart<typeof vi>;
