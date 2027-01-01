RULES['w.possibly'] = (_form, pre, post) => {
  const l = pre.toLowerCase().replace(/[’‘]/g, "'").split(/[.!?;:“”"]/).pop()!.trim();
  const r = post.toLowerCase().split(/[.!;:“”"]/)[0].trim();
  const q = r.includes('?');
  if (q && /^(?:can|could) (?:you|i|we)$/.test(l) &&
      /^(?:borrow|lend|pass|hold|help|open|close|send|bring|spare|give|show|tell me)\b/.test(r))
    return ['w.possibly:o3'];
  if (q && /^(?:how|where|what|who|why|when) (?:can|could|can't|couldn't) (?:i|you|we|he|she|it|they)$/.test(l))
    return ['w.possibly:o2'];
  if (!q && /\b(?:cannot|can't|couldn't|can not|could not)$/.test(l) && /^[a-z]/.test(r))
    return ['w.possibly:o4'];
  if (!q && /\b(?:could|may|might|can)$/.test(l) && !/^(?:can|could|may|might)\b/.test(l) && /^[a-z]/.test(r))
    return ['w.possibly:o1'];
  return null;
};
