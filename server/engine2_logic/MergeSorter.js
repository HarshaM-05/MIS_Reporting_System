/**
 * Engine 2: Core Logic Engine
 * MergeSorter.js (FR-07 - Hand-Built O(n log n) Sorting Algorithm)
 * 
 * STRICT ARCHITECTURAL RULE:
 * This module implements the Divide-and-Conquer Merge Sort algorithm from scratch.
 * Array.prototype.sort() is strictly forbidden and never called.
 */

export class MergeSorter {
  /**
   * Extracts or computes the sort numeric value from a record object.
   * Supports:
   *  - 'cycle_no': cycle sequence number
   *  - 'peak_temp': maximum temperature among all joints (T0..T5)
   *  - 'peak_current': maximum current among all joints (J0..J5)
   *  - Direct property keys on the record
   * 
   * @param {Object} record 
   * @param {string} sortKey 
   * @returns {number}
   */
  static extractValue(record, sortKey) {
    if (!record) return 0;

    if (sortKey === 'cycle_no') {
      return Number(record.cycle_no) || 0;
    }

    if (sortKey === 'peak_temp') {
      if (typeof record.peak_temp === 'number') {
        return record.peak_temp;
      }
      if (Array.isArray(record.joints) && record.joints.length > 0) {
        let maxT = -Infinity;
        for (let i = 0; i < record.joints.length; i++) {
          const t = Number(record.joints[i].temp_celsius);
          if (!isNaN(t) && t > maxT) maxT = t;
        }
        return maxT === -Infinity ? 0 : maxT;
      }
      return Number(record.max_temp) || 0;
    }

    if (sortKey === 'peak_current') {
      if (typeof record.peak_current === 'number') {
        return record.peak_current;
      }
      if (Array.isArray(record.joints) && record.joints.length > 0) {
        let maxA = -Infinity;
        for (let i = 0; i < record.joints.length; i++) {
          const a = Number(record.joints[i].current_amp);
          if (!isNaN(a) && a > maxA) maxA = a;
        }
        return maxA === -Infinity ? 0 : maxA;
      }
      return Number(record.max_current) || 0;
    }

    const val = Number(record[sortKey]);
    return isNaN(val) ? 0 : val;
  }

  /**
   * Compares two records based on the sortKey and direction.
   * 
   * @param {Object} a 
   * @param {Object} b 
   * @param {string} sortKey 
   * @param {'asc'|'desc'} direction 
   * @returns {boolean} true if 'a' should precede or equal 'b'
   */
  static compare(a, b, sortKey, direction = 'asc') {
    const valA = MergeSorter.extractValue(a, sortKey);
    const valB = MergeSorter.extractValue(b, sortKey);

    if (direction.toLowerCase() === 'desc') {
      return valA >= valB;
    }
    return valA <= valB;
  }

  /**
   * Merges two sorted subarrays into one sorted array in O(n) time.
   * Written completely without Array.prototype.sort().
   * 
   * @param {Array<Object>} left 
   * @param {Array<Object>} right 
   * @param {string} sortKey 
   * @param {'asc'|'desc'} direction 
   * @returns {Array<Object>}
   */
  static merge(left, right, sortKey, direction = 'asc') {
    const result = [];
    let i = 0;
    let j = 0;

    while (i < left.length && j < right.length) {
      if (MergeSorter.compare(left[i], right[j], sortKey, direction)) {
        result.push(left[i]);
        i++;
      } else {
        result.push(right[j]);
        j++;
      }
    }

    // Append remaining elements from left subarray
    while (i < left.length) {
      result.push(left[i]);
      i++;
    }

    // Append remaining elements from right subarray
    while (j < right.length) {
      result.push(right[j]);
      j++;
    }

    return result;
  }

  /**
   * Sorts an array of records using the classic Divide-and-Conquer Merge Sort in O(n log n).
   * 
   * @param {Array<Object>} records - Array of records to sort
   * @param {string} sortKey - 'cycle_no' | 'peak_temp' | 'peak_current'
   * @param {'asc'|'desc'} direction - Sort direction
   * @returns {Array<Object>} New sorted array
   */
  static mergeSortRecords(records, sortKey = 'cycle_no', direction = 'asc') {
    if (!Array.isArray(records)) {
      return [];
    }
    if (records.length <= 1) {
      return records.slice();
    }

    const mid = Math.floor(records.length / 2);
    const leftHalf = records.slice(0, mid);
    const rightHalf = records.slice(mid);

    const sortedLeft = MergeSorter.mergeSortRecords(leftHalf, sortKey, direction);
    const sortedRight = MergeSorter.mergeSortRecords(rightHalf, sortKey, direction);

    return MergeSorter.merge(sortedLeft, sortedRight, sortKey, direction);
  }
}
