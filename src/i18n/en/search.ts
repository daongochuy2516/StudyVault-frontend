import type { search as vi } from '../vi/search';
import type { EnPart, SameAsVi } from './types';

export const search = {
  // Header button (shortcut /)
  'search.open': 'Search',
  'search.openShortcut': 'Search (press /)',

  // Page
  'search.title': 'Search',
  'search.input': 'Search content',
  'search.placeholder': 'Spaces, lessons, questions…',
  'search.clear': 'Clear search',
  'search.typeLabel': 'Result type',
  'search.type.all': 'All',
  'search.type.space': 'Spaces',
  'search.type.lesson': 'Lessons',
  'search.type.quiz': 'Quizzes',
  'search.type.question': 'Questions',
  'search.type.other': 'Other',
  'search.inSpace': 'Only in: {space}',
  'search.inSpaceUnknown': 'Only in one space',
  'search.inSpaceClear': 'Remove space filter',
  'search.onlyThisSpace': 'Search only this space',

  // States
  'search.hint.title': 'Type at least 2 characters to search',
  'search.hint.body':
    'Diacritics are optional: “triet hoc” matches “Triết học”. Put a phrase in quotes to match it exactly, and put a minus sign before a word to exclude results containing it.',
  'search.tooLong': 'Your search is longer than 200 characters. Please shorten it.',
  'search.empty.title': 'No results found',
  'search.empty.body':
    'Try other words, fewer words, or choose “All”. Only published content you can view appears here.',
  'search.empty.inSpace': 'No results in this space.',
  'search.total': 'About {count|# result|# results}',
  'search.totalOne': '1 result',
  'search.loadMore': 'Show more results',
  'search.limitReached': 'Showing the maximum number of results. Add words to narrow it down.',
  'search.results': 'Search results',

  // Groups
  'search.group.space': 'Spaces',
  'search.group.lesson': 'Lessons',
  'search.group.quiz': 'Quizzes',
  'search.group.question': 'Questions',
  'search.group.other': 'Files and links',
  'search.groupCount': '{label} ({count})',

  // One result
  'search.kind.space': 'Space',
  'search.kind.lesson': 'Lesson',
  'search.kind.quiz': 'Quiz',
  'search.kind.question': 'Question',
  'search.kind.pdf': 'PDF',
  'search.kind.html': 'HTML page',
  'search.kind.link': 'Link',
  'search.questionNumber': 'Question {number}',
  'search.inHeading': 'Section: {heading}',

  // Help (/help#tim-kiem)
  'search.help.title': 'Search',
  'search.help.intro':
    'The magnifier button in the top bar (or the / key) opens the search page. Results include spaces, lessons (with a snippet and the section containing your words), quizzes, individual questions and other files.',
  'search.help.accents':
    'Search ignores diacritics and case: “duong loi” matches “Đường lối”. The last word also matches the start of words, so results appear while you are still typing.',
  'search.help.syntax':
    'A phrase in quotes (“vật chất”) matches that exact phrase; a minus sign before a word (-ý thức) excludes results containing it; “or” between two words finds either one.',
  'search.help.scope':
    'Only published content you can view appears. Spaces not listed on the home page appear only if you are a member, an editor, or have unlocked them with a password. Drafts and trash never appear, not even for admins.',
  'search.help.questions':
    'Questions match on their text and options; clicking one opens the quiz’s Answer bank at that question. Questions from exam-only quizzes are not shown. Answers and explanations are never searched.',
  'search.help.filters':
    'The type filter (Spaces, Lessons, Quizzes, Questions, Other) is part of the page address, so you can share a link to the results.',
  'search.help.open': 'Open search',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['search.kind.quiz'];
