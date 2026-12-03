/**
 * PDF Data Extractor - Direct Table Parsing for Exact Counts
 * Extracts student data without relying on AI chunking/interpretation
 * Multiple pattern strategies to handle different PDF formats
 */

/**
 * Extract pass count from PDF with multiple pattern strategies
 */
export function extractPassCount(pdfText) {
  if (!pdfText || pdfText.trim().length === 0) {
    return null;
  }

  console.log(`📊 Searching for Pass count in PDF...`);

  // Strategy 1: "Pass: 119" or "PASS: 119" or "Pass = 119"
  let regex = /pass[\s:=]+(\d+)/gi;
  let matches = [...pdfText.matchAll(regex)];
  if (matches.length > 0) {
    const count = parseInt(matches[0][1]);
    if (count >= 0 && count < 10000) {
      console.log(`✅ Found "Pass: ${count}" pattern`);
      return count;
    }
  }

  // Strategy 2: Look for "119 pass" or "119 passed" or "119 student pass"
  regex = /(\d+)\s+(?:students?\s+)?pass(?:ed)?/gi;
  matches = [...pdfText.matchAll(regex)];
  if (matches.length > 0) {
    const count = parseInt(matches[0][1]);
    if (count >= 0 && count < 10000) {
      console.log(`✅ Found "${count} pass" pattern`);
      return count;
    }
  }

  // Strategy 3: Table row parsing - look for lines with "Pass" status and count them
  const lines = pdfText.split('\n');
  let passCount = 0;
  const passLines = [];

  lines.forEach((line) => {
    if (/\bpass\b/i.test(line) && line.length > 5 && !line.toLowerCase().includes('total')) {
      passLines.push(line.trim());
      passCount++;
    }
  });

  if (passCount > 0 && passCount < 200) {
    console.log(`✅ Found ${passCount} lines with "Pass" status`);
    console.log(`Sample pass lines:`, passLines.slice(0, 3));
    return passCount;
  }

  console.log(`❌ Could not extract pass count`);
  return null;
}

/**
 * Extract reappear count from PDF with multiple pattern strategies
 */
export function extractReappearCount(pdfText) {
  if (!pdfText || pdfText.trim().length === 0) {
    return null;
  }

  console.log(`📊 Searching for Reappear count in PDF...`);

  // Strategy 1: "Reappear: 10" or "REAPPEAR: 10"
  let regex = /reappear[\s:=]+(\d+)/gi;
  let matches = [...pdfText.matchAll(regex)];
  if (matches.length > 0) {
    const count = parseInt(matches[0][1]);
    if (count >= 0 && count < 1000) {
      console.log(`✅ Found "Reappear: ${count}" pattern`);
      return { count, source: "structured_pattern" };
    }
  }

  // Strategy 2: "10 reappear" or "10 appear again"
  regex = /(\d+)\s+(?:students?\s+)?(?:reappear|appear\s+again|dobara)/gi;
  matches = [...pdfText.matchAll(regex)];
  if (matches.length > 0) {
    const count = parseInt(matches[0][1]);
    if (count >= 0 && count < 1000) {
      console.log(`✅ Found "${count} reappear" pattern`);
      return { count, source: "count_first_pattern" };
    }
  }

  // Strategy 3: Line-by-line count for "Reappear" status rows
  const lines = pdfText.split('\n');
  let reappearCount = 0;

  lines.forEach((line) => {
    if (/\breappear\b/i.test(line) && line.length > 5 && !line.toLowerCase().includes('total')) {
      reappearCount++;
    }
  });

  if (reappearCount > 0 && reappearCount < 500) {
    console.log(`✅ Found ${reappearCount} lines with "Reappear" status`);
    return { count: reappearCount, source: "line_count" };
  }

  console.log(`❌ Could not extract reappear count`);
  return null;
}

/**
 * Extract total student count with multiple strategies
 */
export function extractTotalStudentCount(pdfText) {
  if (!pdfText || pdfText.trim().length === 0) {
    return null;
  }

  console.log(`📊 Searching for Total student count...`);

  // Strategy 1: "Total: 201" or "Total Students: 201"
  let regex = /(?:total\s+(?:students)?|grand\s+total)[\s:=]+(\d+)/gi;
  let matches = [...pdfText.matchAll(regex)];
  if (matches.length > 0) {
    const count = parseInt(matches[0][1]);
    if (count >= 0 && count < 10000) {
      console.log(`✅ Found "Total: ${count}" pattern`);
      return count;
    }
  }

  // Strategy 2: Sum pass + reappear + fail if available
  const pass = extractPassCount(pdfText);
  const reappear = extractReappearCount(pdfText);
  regex = /fail[\s:=]+(\d+)/gi;
  matches = [...pdfText.matchAll(regex)];
  const fail = matches.length > 0 ? parseInt(matches[0][1]) : 0;

  if (pass !== null && reappear !== null) {
    const total = pass + reappear.count + fail;
    if (total > 0 && total < 10000) {
      console.log(`✅ Calculated Total: ${pass} (pass) + ${reappear.count} (reappear) + ${fail} (fail) = ${total}`);
      return total;
    }
  }

  console.log(`❌ Could not extract total count`);
  return null;
}

/**
 * Extract all statuses and their counts
 */
export function extractStatusSummary(pdfText) {
  if (!pdfText || pdfText.trim().length === 0) {
    return {};
  }

  const statuses = {};
  const pass = extractPassCount(pdfText);
  const reappear = extractReappearCount(pdfText);

  if (pass !== null) statuses.pass = pass;
  if (reappear !== null) statuses.reappear = reappear.count;

  console.log(`📊 Status Summary:`, statuses);
  return statuses;
}

/**
 * Main handler: Check PDF text for direct data before AI processing
 */
export function extractExactAnswer(pdfText, question) {
  const questionLower = question.toLowerCase();

  console.log(`\n🔍 ===== DIRECT PDF EXTRACTION =====`);
  console.log(`Question: "${question}"`);
  console.log(`PDF Text Length: ${pdfText.length} characters\n`);

  // Check for "how many pass" queries
  if (/how\s+many|count|total|kitne/.test(questionLower) && /pass/.test(questionLower)) {
    const pass = extractPassCount(pdfText);
    if (pass !== null) {
      console.log(`✅✅✅ RETURNING PASS COUNT: ${pass}\n`);
      return {
        found: true,
        answer: `Boss, ${pass} students passed.`,
        confidence: "high",
        method: "direct_pass_extraction"
      };
    }
  }

  // Check for "how many reappear" queries
  if (/how\s+many|count|total|kitne/.test(questionLower) && /reappear|appear\s+again|dobara|fail/.test(questionLower)) {
    const result = extractReappearCount(pdfText);
    if (result && result.count >= 0) {
      console.log(`✅✅✅ RETURNING REAPPEAR COUNT: ${result.count}\n`);
      return {
        found: true,
        answer: `Boss, ${result.count} students got reappear.`,
        confidence: "high",
        method: "direct_reappear_extraction"
      };
    }
  }

  // Check for "how many total students" queries
  if (/how\s+many|count|total|kitne/.test(questionLower) && /total|students|overall/i.test(questionLower)) {
    const total = extractTotalStudentCount(pdfText);
    if (total !== null) {
      console.log(`✅✅✅ RETURNING TOTAL COUNT: ${total}\n`);
      return {
        found: true,
        answer: `Boss, total ${total} students hain.`,
        confidence: "high",
        method: "direct_total_extraction"
      };
    }
  }

  console.log(`❌ No direct extraction match - will fallback to AI RAG\n`);
  return {
    found: false,
    answer: null,
    confidence: "low"
  };
}

export default {
  extractPassCount,
  extractReappearCount,
  extractTotalStudentCount,
  extractStatusSummary,
  extractExactAnswer
};
