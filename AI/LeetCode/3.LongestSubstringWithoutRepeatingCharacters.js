
// https://leetcode.com/problems/longest-substring-without-repeating-characters/description/
/**
 * Given a string s, find the length of the longest substring without repeating characters.
 *
 * Example 1:
 *    Input: s = "abcabcbb"
 *    Output: 3
 *    Explanation: The answer is "abc", with the length of 3.
 */
var lengthOfLongestSubstring = function (s) {
    let set = new Set();
    let left = 0, maxLength = 0;
    for (let right = 0; right < s.length; right++) {
        while (set.has(s[right])) {
            set.delete(s[left]);
            left++;
        }
        set.add(s[right]);
        maxLength = Math.max(maxLength, right - left + 1);
    }
    return maxLength;
};

console.log(lengthOfLongestSubstring("abcabcbb"));
console.log(lengthOfLongestSubstring("bbbbb"));
console.log(lengthOfLongestSubstring("pwwkew"));
console.log(lengthOfLongestSubstring(""));
