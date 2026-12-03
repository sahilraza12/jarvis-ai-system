export function getReplyStyle(question = '') {
  const query = question.toLowerCase();
  const hinglishPattern = /\b(?:kya|hai|hain|ho|hoga|kaise|kyun|nahi|bata|batao|btaw|bolo|kar|karo|karna|khol|kholo|chalao|chahiye|madad|jarvis|sir|boss|aap|main|mujhe|koi|samjha|samjhao|kitne|kaun|kahan|isme|usme|isne|abhi|jao|jaake|par|pe|mein|me)\b/i;
  const hindiScriptPattern = /[\u0900-\u097F]/;

  if (hindiScriptPattern.test(question) || hinglishPattern.test(query)) {
    return 'hinglish';
  }
  return 'english';
}
