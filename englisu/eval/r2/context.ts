// Apply to the beginner supplement only, before ranking and filling slots.
export function blockedPair(lemma:string, right:string):boolean {
  return (lemma === 'see' && /^\s+to\b/i.test(right)) ||
    (lemma === 'give' && /^\s+way\b/i.test(right));
}

// Keep "hang on a minute" and "hang on to ..." available for confirmation.
export function blockedPhrase(id:string, right:string):boolean {
  return id === 'en.hang_on' &&
    /^\s+(?:me|you|him|her|it|us|them|the|an?|this|that|these|those|my|your|his|its|our|their|some|any|every|each|another)\b/i.test(right) &&
    !/^\s+a\s+(?:minute|moment|second|sec|bit|while)\b/i.test(right);
}
