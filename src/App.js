import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import madfcLogo from './assets/images/madfc-logo.png';
import madfcWordmark from './assets/images/madfc-wordmark.png';
import matchAnalyses from './data/playerReviews';
import internalMatches from './data/internalMatches';
import Scoreboard from './Scoreboard';
import {
  ALL_SEASONS,
  SEASON_STORAGE_KEY,
  buildSeasonOptions,
  filterMatchesBySeason,
  formatSeasonLabel,
  getKoreanSeasonYear,
  restoreSeasonSelection,
  serializeSeasonSelection,
} from './seasonUtils';
import './index.css';

export const seasonData = {
  club: 'Mad FC',
  season: '2026 시즌',
  players: [
    { id: 'p1', name: '박경민', position: 'DF' },
    { id: 'p2', name: '최용호', position: 'MF', guest: true },
    { id: 'p3', name: '고유순', position: 'FW' },
    { id: 'p4', name: '김장엽', position: 'DF' },
    { id: 'p5', name: '이현규', position: 'DF', guest: true },
    { id: 'p6', name: '전창욱', position: 'MF' },
    { id: 'p7', name: '박진규', position: 'FW' },
    { id: 'p8', name: '전대영', position: 'FW', guest: true },
    { id: 'p9', name: '이동섭', position: 'DF' },
    { id: 'p10', name: '조도연', position: 'FW' },
    { id: 'p11', name: '유재홍', position: 'MF' },
    { id: 'p12', name: '황훈식', position: 'MF', guest: true },
    { id: 'p13', name: '허진강', position: 'DF', guest: true },
    { id: 'p14', name: '류경상', position: 'FW', guest: true },
    { id: 'p15', name: '정세영', position: 'FW', guest: true },
    { id: 'p16', name: '정연규', position: 'MF', guest: true },
    { id: 'p17', name: '곽찬웅', position: 'FW', guest: true },
    { id: 'p18', name: '이명건', position: 'MF', guest: true },
    { id: 'p19', name: '김태우', position: 'FW', guest: true },
  ],
  matches: [
    {
      id: '20260905',
      date: '2026-09-05',
      venue: '용산',
      opponent: '연규네',
      teamScore: 21,
      opponentScore: 12,
      quarters: [
        { label: '1쿼터', cumulativeScore: '3:1', players: ['김장엽', '이현규', '고유순', '전대영', '최용호'], for: 3, against: 1, events: [{ type: 'goal', scorer: '김장엽', assist: '최용호' }, { type: 'goal', scorer: '고유순', assist: '이현규' }, { type: 'goal', scorer: '고유순', assist: '이현규' }, { type: 'against' }] },
        { label: '2쿼터', cumulativeScore: '4:5', players: ['박경민', '전창욱', '박진규', '전대영', '최용호'], for: 1, against: 4, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '최용호' }, { type: 'against' }] },
        { label: '3쿼터', cumulativeScore: '10:5', players: ['최용호', '박경민', '이현규', '김장엽', '고유순'], for: 6, against: 0, events: [{ type: 'goal', scorer: '박경민' }, { type: 'goal', scorer: '최용호', assist: '박경민' }, { type: 'goal', scorer: '이현규' }, { type: 'goal', scorer: '박경민' }, { type: 'goal', scorer: '박경민', assist: '최용호' }, { type: 'goal', scorer: '최용호', assist: '박경민' }] },
        { label: '4쿼터', cumulativeScore: '14:6', players: ['박진규', '전창욱', '김장엽', '전대영', '이현규'], for: 4, against: 1, events: [{ type: 'goal', scorer: '김장엽', assist: '전창욱' }, { type: 'goal', scorer: '김장엽', assist: '박진규' }, { type: 'goal', scorer: '이현규' }, { type: 'goal', scorer: '전창욱', assist: '김장엽' }, { type: 'against' }] },
        { label: '5쿼터', cumulativeScore: '15:6', players: ['이현규', '최용호', '고유순', '박경민', '전대영'], for: 1, against: 0, events: [{ type: 'goal', scorer: '고유순', assist: '최용호' }] },
        { label: '6쿼터', cumulativeScore: '15:8', players: ['박진규', '김장엽', '전대영', '전창욱', '고유순'], for: 0, against: 2, events: [{ type: 'against' }, { type: 'against' }] },
        { label: '7쿼터', cumulativeScore: '17:11', players: ['최용호', '고유순', '전창욱', '전대영', '박경민'], for: 2, against: 3, events: [{ type: 'goal', scorer: '고유순', assist: '최용호' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '전창욱' }] },
        { label: '8쿼터', cumulativeScore: '21:12', players: ['박진규', '최용호', '김장엽', '고유순', '박경민'], for: 4, against: 1, events: [{ type: 'goal', scorer: '박경민', assist: '김장엽' }, { type: 'goal', scorer: '박진규' }, { type: 'goal', scorer: '박경민', assist: '박진규' }, { type: 'goal', scorer: '고유순', assist: '박경민' }, { type: 'against' }] },
      ],
      playerStats: {
        p1: { attendanceScore: 2, goals: 5, assists: 3, appearances: [false, true, true, false, true, false, true, true] },
        p2: { attendanceScore: 0, goals: 3, assists: 4, appearances: [true, true, true, false, true, false, true, true] },
        p3: { attendanceScore: 2, goals: 5, assists: 0, appearances: [true, false, true, false, true, true, true, true] },
        p4: { attendanceScore: 3, goals: 3, assists: 2, appearances: [true, false, true, true, false, true, false, true] },
        p5: { attendanceScore: 0, goals: 2, assists: 2, appearances: [true, false, true, true, true, false, false, false] },
        p6: { attendanceScore: 1, goals: 2, assists: 1, appearances: [false, true, false, true, false, true, true, false] },
        p7: { attendanceScore: 3, goals: 1, assists: 2, appearances: [false, true, false, true, false, true, false, true] },
        p8: { attendanceScore: 0, goals: 0, assists: 0, appearances: [true, true, false, true, true, true, true, false] },
      },
    },
    {
      id: '20261003',
      date: '2026-10-03',
      venue: '광명',
      opponent: 'Hey FC',
      teamScore: 17,
      opponentScore: 15,
      quarters: [
        { label: '1쿼터', cumulativeScore: '0:2', players: ['고유순', '황훈식', '김장엽', '박경민', '허진강', '유재홍'], for: 0, against: 2, events: [{ type: 'against' }, { type: 'against' }] },
        { label: '2쿼터', cumulativeScore: '1:4', players: ['고유순', '박경민', '전창욱', '허진강', '유재홍', '황훈식'], for: 1, against: 2, events: [{ type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '고유순', assist: '허진강' }] },
        { label: '3쿼터', cumulativeScore: '3:4', players: ['고유순', '류경상', '전창욱', '허진강', '김장엽', '황훈식'], for: 2, against: 0, events: [{ type: 'goal', scorer: '류경상', assist: '고유순' }, { type: 'goal', scorer: '류경상', assist: '고유순' }] },
        { label: '4쿼터', cumulativeScore: '5:8', players: ['박경민', '전창욱', '김장엽', '황훈식', '유재홍', '고유순'], for: 2, against: 4, events: [{ type: 'against' }, { type: 'goal', scorer: '김장엽' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '황훈식', assist: '유재홍' }, { type: 'against' }] },
        { label: '5쿼터', cumulativeScore: '11:9', players: ['황훈식', '고유순', '박경민', '류경상', '허진강', '유재홍'], for: 6, against: 1, events: [{ type: 'goal', scorer: '고유순', assist: '황훈식' }, { type: 'goal', scorer: '고유순', assist: '황훈식' }, { type: 'goal', scorer: '류경상', assist: '허진강' }, { type: 'goal', scorer: '박경민', assist: '허진강' }, { type: 'goal', scorer: '황훈식', assist: '고유순' }, { type: 'against' }, { type: 'goal', scorer: '황훈식' }] },
        { label: '6쿼터', cumulativeScore: '13:13', players: ['전창욱', '허진강', '유재홍', '박경민', '류경상', '김장엽'], for: 2, against: 4, events: [{ type: 'goal', scorer: '허진강', assist: '박경민' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '유재홍', assist: '김장엽' }, { type: 'against' }, { type: 'against' }] },
        { label: '7쿼터', cumulativeScore: '17:15', players: ['전창욱', '허진강', '황훈식', '고유순', '류경상', '김장엽'], for: 4, against: 2, events: [{ type: 'goal', scorer: '황훈식', assist: '고유순' }, { type: 'goal', scorer: '류경상', assist: '황훈식' }, { type: 'against' }, { type: 'goal', scorer: '전창욱', assist: '류경상' }, { type: 'goal', scorer: '고유순', assist: '황훈식' }, { type: 'against' }] },
      ],
      playerStats: {
        p1: { attendanceScore: 3, goals: 1, assists: 1, appearances: [true, true, false, true, true, true, false] },
        p3: { attendanceScore: 3, goals: 4, assists: 4, appearances: [true, true, true, true, true, false, true] },
        p4: { attendanceScore: 3, goals: 1, assists: 1, appearances: [true, false, true, true, false, true, true] },
        p6: { attendanceScore: 1, goals: 1, assists: 0, appearances: [false, true, true, true, false, true, true] },
        p11: { attendanceScore: 1, goals: 1, assists: 1, appearances: [true, true, false, true, true, true, false] },
        p12: { attendanceScore: 0, goals: 4, assists: 4, appearances: [true, true, true, true, true, false, true] },
        p13: { attendanceScore: 0, goals: 1, assists: 3, appearances: [true, true, true, false, true, true, true] },
        p14: { attendanceScore: 0, goals: 4, assists: 1, appearances: [false, false, true, false, true, true, true] },
      },
    },
    {
      id: '20261024',
      date: '2026-10-24',
      venue: '용산',
      opponent: '디멘시아',
      teamScore: 7,
      opponentScore: 12,
      quarters: [
        { label: '1쿼터', cumulativeScore: '2:2', players: ['고유순', '김장엽', '유재홍', '허진강', '정세영', '박진규'], for: 2, against: 2, events: [{ type: 'against' }, { type: 'goal', scorer: '김장엽', assist: '허진강' }, { type: 'against' }, { type: 'goal', scorer: '정세영' }] },
        { label: '2쿼터', cumulativeScore: '2:3', players: ['박경민', '정연규', '박진규', '고유순', '허진강', '전대영'], for: 0, against: 1, events: [{ type: 'against' }] },
        { label: '3쿼터', cumulativeScore: '3:7', players: ['유재홍', '정세영', '전대영', '박경민', '정연규', '김장엽'], for: 1, against: 4, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '김장엽', assist: '정세영' }] },
        { label: '4쿼터', cumulativeScore: '3:9', players: ['박진규', '고유순', '허진강', '정세영', '김장엽', '유재홍'], for: 0, against: 2, events: [{ type: 'against' }, { type: 'against' }] },
        { label: '5쿼터', cumulativeScore: '3:10', players: ['박진규', '허진강', '정연규', '전대영', '유재홍', '고유순'], for: 0, against: 1, events: [{ type: 'against' }] },
        { label: '6쿼터', cumulativeScore: '6:10', players: ['정세영', '허진강', '고유순', '전대영', '김장엽', '정연규'], for: 3, against: 0, events: [{ type: 'goal', scorer: '허진강' }, { type: 'goal', scorer: '정세영', assist: '정연규' }, { type: 'goal', scorer: '정연규', assist: '정세영' }] },
        { label: '7쿼터', cumulativeScore: '7:12', players: ['유재홍', '김장엽', '허진강', '정세영', '전대영', '고유순'], for: 1, against: 2, events: [{ type: 'goal', scorer: '정세영' }, { type: 'against' }, { type: 'against' }] },
      ],
      playerStats: {
        p1: { attendanceScore: 1, goals: 0, assists: 0, appearances: [false, true, true, false, false, false, false] },
        p3: { attendanceScore: 3, goals: 0, assists: 0, appearances: [true, true, false, true, true, true, true] },
        p4: { attendanceScore: 3, goals: 2, assists: 0, appearances: [true, false, true, true, false, true, true] },
        p7: { attendanceScore: 3, goals: 0, assists: 0, appearances: [true, true, false, true, true, false, false] },
        p8: { attendanceScore: 0, goals: 0, assists: 0, appearances: [false, true, true, false, true, true, true] },
        p11: { attendanceScore: 3, goals: 0, assists: 0, appearances: [true, false, true, true, true, false, true] },
        p13: { attendanceScore: 0, goals: 1, assists: 1, appearances: [true, true, false, true, true, true, true] },
        p15: { attendanceScore: 0, goals: 3, assists: 2, appearances: [true, false, true, true, false, true, true] },
        p16: { attendanceScore: 0, goals: 1, assists: 1, appearances: [false, true, true, false, true, true, false] },
      },
    },
    {
      id: '20261107',
      matchType: 'external',
      date: '2026-11-07',
      venue: '마포',
      opponent: '삼일FC',
      teamScore: 20,
      opponentScore: 12,
      quarters: [
        { label: '1쿼터', cumulativeScore: '7:0', players: ['고유순', '김장엽', '전창욱', '조도연', '이명건'], goalkeeper: '고유순', for: 7, against: 0, events: [{ type: 'goal', scorer: '이명건' }, { type: 'goal', scorer: '김장엽', assist: '고유순' }, { type: 'goal', scorer: '고유순', assist: '조도연' }, { type: 'goal', scorer: '조도연', assist: '이명건' }, { type: 'goal', scorer: '조도연', assist: '전창욱' }, { type: 'goal', scorer: '조도연' }, { type: 'goal', scorer: '조도연', assist: '김장엽' }] },
        { label: '2쿼터', cumulativeScore: '7:0', players: ['고유순', '전대영', '조도연', '이명건', '곽찬웅'], goalkeeper: '조도연', for: 0, against: 0, events: [] },
        { label: '3쿼터', cumulativeScore: '13:1', players: ['김장엽', '전창욱', '전대영', '이명건', '곽찬웅'], goalkeeper: '김장엽', for: 6, against: 1, events: [{ type: 'goal', scorer: '전창욱', assist: '이명건' }, { type: 'goal', scorer: '곽찬웅', assist: '전대영' }, { type: 'goal', scorer: '이명건', assist: '전창욱' }, { type: 'goal', scorer: '곽찬웅' }, { type: 'goal', scorer: '곽찬웅', assist: '전창욱' }, { type: 'goal', scorer: '곽찬웅', assist: '전대영' }, { type: 'against' }] },
        { label: '4쿼터', cumulativeScore: '13:6', players: ['고유순', '김장엽', '전창욱', '조도연', '이명건'], goalkeeper: '전창욱', for: 0, against: 5, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }] },
        { label: '5쿼터', cumulativeScore: '13:6', players: ['고유순', '전창욱', '전대영', '조도연', '곽찬웅'], goalkeeper: '곽찬웅', for: 0, against: 0, events: [] },
        { label: '6쿼터', cumulativeScore: '15:8', players: ['김장엽', '전창욱', '전대영', '이명건', '곽찬웅'], goalkeeper: '전대영', for: 2, against: 2, events: [{ type: 'goal', scorer: '곽찬웅', assist: '전창욱' }, { type: 'goal', scorer: '김장엽' }, { type: 'against' }, { type: 'against' }] },
        { label: '7쿼터', cumulativeScore: '17:10', players: ['고유순', '김장엽', '전대영', '조도연', '곽찬웅'], goalkeeper: '김장엽', for: 2, against: 2, events: [{ type: 'against' }, { type: 'goal', scorer: '곽찬웅', assist: '고유순' }, { type: 'goal', scorer: '조도연', assist: '곽찬웅' }, { type: 'against' }] },
        { label: '8쿼터', cumulativeScore: '20:12', players: ['고유순', '김장엽', '전창욱', '전대영', '조도연', '곽찬웅'], goalkeeper: '전대영', for: 3, against: 2, events: [{ type: 'against' }, { type: 'goal', scorer: '김장엽', assist: '고유순' }, { type: 'goal', scorer: '곽찬웅', assist: '조도연' }, { type: 'goal', scorer: '조도연', assist: '곽찬웅' }, { type: 'against' }] },
      ],
      playerStats: {
        p3: { attendanceScore: 3, goals: 1, assists: 3, appearances: [true, true, false, true, true, false, true, true], goalkeeperAppearances: [true, false, false, false, false, false, false, false] },
        p17: { attendanceScore: 0, goals: 7, assists: 2, appearances: [false, true, true, false, true, true, true, true], goalkeeperAppearances: [false, false, false, false, true, false, false, false] },
        p4: { attendanceScore: 3, goals: 3, assists: 1, appearances: [true, false, true, true, false, true, true, true], goalkeeperAppearances: [false, false, true, false, false, false, true, false] },
        p18: { attendanceScore: 0, goals: 2, assists: 2, appearances: [true, true, true, true, false, true, false, false], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p8: { attendanceScore: 0, goals: 0, assists: 2, appearances: [false, true, true, false, true, true, true, true], goalkeeperAppearances: [false, false, false, false, false, true, false, true] },
        p6: { attendanceScore: 3, goals: 1, assists: 4, appearances: [true, false, true, true, true, true, false, true], goalkeeperAppearances: [false, false, false, true, false, false, false, false] },
        p10: { attendanceScore: 3, goals: 6, assists: 2, appearances: [true, true, false, true, true, false, true, true], goalkeeperAppearances: [false, true, false, false, false, false, false, false] },
      },
    },
    {
      id: '20261219',
      matchType: 'external',
      date: '2026-12-19',
      venue: '마포',
      opponent: 'FC거머스',
      teamScore: 19,
      opponentScore: 19,
      quarters: [
        { label: '1쿼터', cumulativeScore: '1:6', players: ['고유순', '김장엽', '이동섭', '유재홍', '김태우'], goalkeeper: '유재홍', for: 1, against: 6, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '김장엽', assist: '이동섭' }] },
        { label: '2쿼터', cumulativeScore: '4:8', players: ['고유순', '전창욱', '박진규', '유재홍', '곽찬웅'], goalkeeper: '박진규', for: 3, against: 2, events: [{ type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '고유순' }, { type: 'goal', scorer: '곽찬웅', assist: '고유순' }, { type: 'goal', scorer: '유재홍', assist: '전창욱' }] },
        { label: '3쿼터', cumulativeScore: '6:9', players: ['김장엽', '전창욱', '박진규', '이동섭', '김태우'], goalkeeper: '박진규', for: 2, against: 1, events: [{ type: 'goal', scorer: '이동섭', assist: '전창욱' }, { type: 'goal', scorer: '김태우', assist: '이동섭' }, { type: 'against' }] },
        { label: '4쿼터', cumulativeScore: '8:9', players: ['고유순', '김장엽', '박진규', '유재홍', '곽찬웅'], goalkeeper: '박진규', for: 2, against: 0, events: [{ type: 'goal', scorer: '곽찬웅', assist: '김장엽' }, { type: 'goal', scorer: '김장엽', assist: '유재홍' }] },
        { label: '5쿼터', cumulativeScore: '9:14', players: ['이동섭', '전창욱', '박진규', '곽찬웅', '김태우'], goalkeeper: '박진규', for: 1, against: 5, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'against' }, { type: 'goal', scorer: '고유순', assist: '전창욱' }] },
        { label: '6쿼터', cumulativeScore: '10:15', players: ['고유순', '김장엽', '박진규', '이동섭', '유재홍'], goalkeeper: '박진규', for: 1, against: 1, events: [{ type: 'against' }, { type: 'goal', scorer: '김장엽', assist: '유재홍' }] },
        { label: '7쿼터', cumulativeScore: '15:18', players: ['이동섭', '전창욱', '박진규', '곽찬웅', '김태우'], goalkeeper: '박진규', for: 5, against: 3, events: [{ type: 'against' }, { type: 'goal', scorer: '유재홍', assist: '전창욱' }, { type: 'against' }, { type: 'goal', scorer: '곽찬웅' }, { type: 'goal', scorer: '유재홍', assist: '박진규' }, { type: 'goal', scorer: '곽찬웅' }, { type: 'goal', scorer: '고유순', assist: '전창욱' }, { type: 'against' }] },
        { label: '8쿼터', cumulativeScore: '19:19', players: ['고유순', '김장엽', '유재홍', '곽찬웅', '김태우'], goalkeeper: '유재홍', for: 4, against: 1, events: [{ type: 'goal', scorer: '고유순', assist: '김태우' }, { type: 'against' }, { type: 'goal', scorer: '고유순', assist: '곽찬웅' }, { type: 'goal', scorer: '곽찬웅' }, { type: 'goal', scorer: '곽찬웅', assist: '김장엽' }] },
      ],
      playerStats: {
        p3: { attendanceScore: 3, goals: 5, assists: 1, appearances: [true, true, false, true, false, true, false, true], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p17: { attendanceScore: 0, goals: 6, assists: 1, appearances: [false, true, false, true, true, false, true, true], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p4: { attendanceScore: 3, goals: 3, assists: 2, appearances: [true, false, true, true, false, true, false, true], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p19: { attendanceScore: 0, goals: 1, assists: 1, appearances: [true, false, true, false, true, false, true, true], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p7: { attendanceScore: 3, goals: 0, assists: 1, appearances: [false, true, true, true, true, true, true, false], goalkeeperAppearances: [false, true, true, true, true, true, true, false] },
        p11: { attendanceScore: 3, goals: 3, assists: 2, appearances: [true, true, false, true, false, true, false, true], goalkeeperAppearances: [true, false, false, false, false, false, false, true] },
        p9: { attendanceScore: 3, goals: 1, assists: 2, appearances: [true, false, true, false, true, true, true, false], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
        p6: { attendanceScore: 3, goals: 0, assists: 5, appearances: [false, true, true, false, true, false, true, false], goalkeeperAppearances: [false, false, false, false, false, false, false, false] },
      },
    },
    {
      id: '20261204',
      matchType: 'external',
      date: '2026-12-04',
      venue: '마포',
      opponent: '감사FC',
      teamScore: 32,
      opponentScore: 14,
      quarters: [
        { label: '1쿼터', cumulativeScore: '3:2', players: ['박경민', '고유순', '김장엽', '황훈식', '정연규'], goalkeeper: '김장엽', for: 3, against: 2, events: [{ type: 'against' }, { type: 'goal', scorer: '황훈식', assist: '박경민' }, { type: 'goal', scorer: '황훈식' }, { type: 'goal', scorer: '박경민', assist: '정연규' }, { type: 'against' }] },
        { label: '2쿼터', cumulativeScore: '9:2', players: ['박경민', '김장엽', '전대영', '황훈식', '정연규'], goalkeeper: '황훈식', for: 6, against: 0, events: [{ type: 'goal', scorer: '정연규' }, { type: 'goal', scorer: '박경민', assist: '전대영' }, { type: 'goal', scorer: '정연규' }, { type: 'goal', scorer: '김장엽', assist: '황훈식' }, { type: 'goal', scorer: '정연규' }, { type: 'goal', scorer: '박경민', assist: '김장엽' }] },
        { label: '3쿼터', cumulativeScore: '12:5', players: ['고유순', '전대영', '유재홍', '황훈식', '정연규'], goalkeeper: '정연규', for: 3, against: 3, events: [{ type: 'goal', scorer: '유재홍', assist: '황훈식' }, { type: 'against' }, { type: 'goal', scorer: '고유순', assist: '유재홍' }, { type: 'goal', scorer: '고유순' }, { type: 'against' }, { type: 'against' }] },
        { label: '4쿼터', cumulativeScore: '12:8', players: ['박경민', '고유순', '김장엽', '전대영', '유재홍'], goalkeeper: '유재홍', for: 0, against: 3, events: [{ type: 'against' }, { type: 'against' }, { type: 'against' }] },
        { label: '5쿼터', cumulativeScore: '17:9', players: ['박경민', '김장엽', '유재홍', '황훈식', '정연규'], goalkeeper: '박경민', for: 5, against: 1, events: [{ type: 'goal', scorer: '김장엽', assist: '황훈식' }, { type: 'goal', scorer: '김장엽' }, { type: 'against' }, { type: 'goal', scorer: '황훈식', assist: '김장엽' }, { type: 'goal', scorer: '황훈식' }, { type: 'goal', scorer: '황훈식', assist: '유재홍' }] },
        { label: '6쿼터', cumulativeScore: '21:11', players: ['박경민', '고유순', '전대영', '황훈식', '정연규'], goalkeeper: '전대영', for: 4, against: 2, events: [{ type: 'goal', scorer: '정연규', assist: '전대영' }, { type: 'against' }, { type: 'goal', scorer: '황훈식', assist: '고유순' }, { type: 'against' }, { type: 'goal', scorer: '박경민', assist: '황훈식' }, { type: 'goal', scorer: '황훈식', assist: '전대영' }] },
        { label: '7쿼터', cumulativeScore: '27:12', players: ['박경민', '고유순', '김장엽', '전대영', '유재홍'], goalkeeper: '고유순', for: 6, against: 1, events: [{ type: 'goal', scorer: '전대영' }, { type: 'goal', scorer: '유재홍', assist: '박경민' }, { type: 'goal', scorer: '김장엽', assist: '박경민' }, { type: 'goal', scorer: '유재홍', assist: '전대영' }, { type: 'goal', scorer: '유재홍', assist: '전대영' }, { type: 'goal', scorer: '박경민', assist: '전대영' }, { type: 'against' }] },
        { label: '8쿼터', cumulativeScore: '32:14', players: ['고유순', '전대영', '유재홍', '황훈식', '정연규'], goalkeeper: '유재홍', for: 5, against: 2, events: [{ type: 'goal', scorer: '고유순', assist: '황훈식' }, { type: 'goal', scorer: '황훈식', assist: '유재홍' }, { type: 'goal', scorer: '전대영', assist: '고유순' }, { type: 'goal', scorer: '고유순', assist: '황훈식' }, { type: 'goal', scorer: '황훈식', assist: '고유순' }, { type: 'against' }, { type: 'against' }] },
      ],
      playerStats: {
        p3: { attendanceScore: 3, goals: 4, assists: 3, appearances: [true, false, true, true, false, true, true, true], goalkeeperAppearances: [false, false, false, false, false, false, true, false] },
        p4: { attendanceScore: 3, goals: 4, assists: 2, appearances: [true, true, false, true, true, false, true, false], goalkeeperAppearances: [true, false, false, false, false, false, false, false] },
        p1: { attendanceScore: 3, goals: 5, assists: 3, appearances: [true, true, false, true, true, true, true, false], goalkeeperAppearances: [false, false, false, false, true, false, false, false] },
        p11: { attendanceScore: 1, goals: 4, assists: 3, appearances: [false, false, true, true, true, false, true, true], goalkeeperAppearances: [false, false, false, true, false, false, false, true] },
        p8: { attendanceScore: 0, goals: 2, assists: 6, appearances: [false, true, true, true, false, true, true, true], goalkeeperAppearances: [false, false, false, false, false, true, false, false] },
        p16: { attendanceScore: 0, goals: 4, assists: 1, appearances: [true, true, true, false, true, true, false, true], goalkeeperAppearances: [false, false, true, false, false, false, false, false] },
        p12: { attendanceScore: 0, goals: 9, assists: 6, appearances: [true, true, true, false, true, true, false, true], goalkeeperAppearances: [false, true, false, false, false, false, false, false] },
      },
    },
    ...internalMatches,
  ],
};

const RANK_METRICS = [
  { key: 'goals', label: '득점' },
  { key: 'assists', label: '어시스트' },
  { key: 'points', label: '공격P' },
];

function App() {
  const reportRef = useRef(null);
  const matchSectionRef = useRef(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const sourceData = seasonData;
  const currentSeason = getKoreanSeasonYear();
  const seasonOptions = buildSeasonOptions(sourceData.matches, currentSeason);
  const [selectedSeason, setSelectedSeason] = useState(() => restoreSeasonSelection(
    window.localStorage.getItem(SEASON_STORAGE_KEY),
    seasonOptions,
    currentSeason,
  ));
  const data = {
    ...sourceData,
    matches: filterMatchesBySeason(sourceData.matches, selectedSeason, currentSeason),
  };
  const officialMatches = data.matches.filter((match) => !isInternalMatch(match));
  const matchesNewestFirst = [...officialMatches].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const allMatchesNewestFirst = [...data.matches].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const displayedRecentMatches = matchesNewestFirst.slice(0, 5);
  const [selectedMatchId, setSelectedMatchId] = useState(allMatchesNewestFirst[0]?.id ?? '');
  const [selectedRecentMatchId, setSelectedRecentMatchId] = useState(displayedRecentMatches[0]?.id ?? '');
  const [includeGuests, setIncludeGuests] = useState(false);
  const [rankingMetric, setRankingMetric] = useState('goals');
  const [activeMatchTab, setActiveMatchTab] = useState('summary');
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [isStatsInfoOpen, setIsStatsInfoOpen] = useState(false);
  const selectedMatch = data.matches.find((match) => match.id === selectedMatchId) ?? allMatchesNewestFirst[0] ?? null;
  const seasonRows = buildSeasonStats(data);
  const selectedPlayerDetail = selectedPlayerId ? buildPlayerDetail(data, seasonRows, selectedPlayerId) : null;
  const visibleSeasonRows = includeGuests ? seasonRows : seasonRows.filter((row) => !row.guest);
  const summary = buildSummary(data);
  const winRate = summary.matches ? Math.round((summary.wins / summary.matches) * 100) : 0;
  const recentResults = [...displayedRecentMatches].reverse().map(getResult);
  const selectedRecentMatch = displayedRecentMatches.find((match) => match.id === selectedRecentMatchId) ?? displayedRecentMatches[0];
  const rankingRows = buildRankingRows(visibleSeasonRows, rankingMetric).slice(0, 5);
  const topRankingValue = Math.max(...rankingRows.map((row) => row.rankValue), 1);
  const selectedMatchPlayers = selectedMatch ? data.players
    .filter((player) => {
      const stat = selectedMatch.playerStats[player.id];
      return isInternalMatch(selectedMatch) ? Boolean(stat) : stat?.appearances?.some(Boolean);
    })
    .sort((a, b) => {
      if (!isInternalMatch(selectedMatch)) return 0;
      return selectedMatch.playerOrder.indexOf(a.id) - selectedMatch.playerOrder.indexOf(b.id);
    }) : [];
  const selectedMatchAnalysis = selectedMatch ? buildMatchAnalysis(selectedMatch, selectedMatchPlayers, matchAnalyses) : null;

  useEffect(() => {
    window.localStorage.setItem(
      SEASON_STORAGE_KEY,
      serializeSeasonSelection(selectedSeason, currentSeason),
    );
  }, [currentSeason, selectedSeason]);

  useEffect(() => {
    setSelectedMatchId(allMatchesNewestFirst[0]?.id ?? '');
    setSelectedRecentMatchId(displayedRecentMatches[0]?.id ?? '');
    setSelectedPlayerId(null);
    setActiveMatchTab('summary');
  }, [selectedSeason]);

  function openMatchDetail(matchId) {
    setSelectedMatchId(matchId);
    setActiveMatchTab('summary');
    window.requestAnimationFrame(() => {
      matchSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  useEffect(() => {
    if (!selectedPlayerDetail) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setSelectedPlayerId(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedPlayerDetail]);

  useEffect(() => {
    if (!isStatsInfoOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsStatsInfoOpen(false);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isStatsInfoOpen]);

  async function downloadImage() {
    if (!reportRef.current) return;

    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true,
        backgroundColor: '#101624',
        pixelRatio: 2,
        filter: (node) => !node.classList?.contains('no-export'),
      });
      const link = document.createElement('a');
      link.download = `mad-fc-${selectedMatch?.id ?? selectedSeason}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsDownloading(false);
    }
  }

  if (['/internal-match', '/scoreboard'].includes(window.location.pathname.replace(/\/+$/, ''))) {
    return <Scoreboard players={data.players} />;
  }

  return (
    <div className="export-stage">
      <main className="mad-page" ref={reportRef}>
        <section className="hero-panel">
          <img className="hero-watermark" src={madfcLogo} alt="" aria-hidden="true" />
          <div className="club-brand">
            <div className="club-title">
              <img className="club-wordmark" src={madfcWordmark} alt="MAD FC" />
              <p>FUTSAL CLUB</p>
              <p>SINCE 2012</p>
            </div>
          </div>

          <div className="hero-actions">
            <label className="season-selector">
              <span>SEASON</span>
              <select
                aria-label="시즌 선택"
                value={selectedSeason}
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectedSeason(value === ALL_SEASONS ? ALL_SEASONS : Number(value));
                }}
              >
                {seasonOptions.map((year) => <option value={year} key={year}>{year} 시즌</option>)}
                <option value={ALL_SEASONS}>전체 누적</option>
              </select>
            </label>
            <a className="internal-match-link no-export" href="/internal-match">스코어보드</a>
            <button className="download-button no-export" type="button" onClick={downloadImage} disabled={isDownloading}>
              {isDownloading ? '이미지 생성 중' : '이미지 다운로드'}
            </button>
          </div>
        </section>

        <section className="top-kpis">
          <MetricCard icon="%" label="승률" value={`${winRate}%`} note={`${summary.wins}승 ${summary.draws}무 ${summary.losses}패`} tone="gold" />
          <MetricCard icon="G" label="총 득점" value={summary.goalsFor} note={`경기당 ${toFixed(summary.goalsFor / summary.matches)}골`} tone="blue" />
          <MetricCard icon="+/-" label="득실차" value={formatSigned(summary.goalDiff)} note={`${summary.goalsFor}득점 / ${summary.goalsAgainst}실점`} tone="green" />
          <MetricCard
            icon="W"
            label="최근 흐름"
            value={recentResults.map((result, index) => (
              <span className={`recent-form-result ${resultClass(result)}`} key={`${result}-${index}`}>{result}</span>
            ))}
            valueClassName="recent-form-value"
            note={`최근 ${recentResults.length}경기`}
            tone="red"
          />
        </section>

        <section className="stats-filter-row" aria-label="용병 통계 필터">
          <div className="guest-filter" role="group" aria-label="용병 포함 여부">
            <button type="button" className={!includeGuests ? 'active' : ''} onClick={() => setIncludeGuests(false)}>
              용병 제외
            </button>
            <button type="button" className={includeGuests ? 'active' : ''} onClick={() => setIncludeGuests(true)}>
              용병 포함
            </button>
          </div>
        </section>

        <section className="insight-grid">
          <article className="panel-card">
            <SectionTitle eyebrow="Season Record" title="시즌 전적" />
            <ResultBar label="승" value={summary.wins} total={summary.matches} tone="win" />
            <ResultBar label="무" value={summary.draws} total={summary.matches} tone="draw" />
            <ResultBar label="패" value={summary.losses} total={summary.matches} tone="loss" />
            <div className="mini-summary">
              <StatBlock label="전체 선수" value={`${data.players.length}명`} />
              <StatBlock label="팀득점" value={summary.goalsFor} />
              <StatBlock label="팀실점" value={summary.goalsAgainst} />
            </div>
          </article>

          <article className="panel-card recent-form-card">
            <SectionTitle eyebrow="Recent Form" title="최근 전적" />
            <div className="recent-match-list">
              {displayedRecentMatches.map((match) => {
                const result = getResult(match);

                return (
                  <button type="button" className="recent-match-item" onClick={() => openMatchDetail(match.id)} key={match.id}>
                    <span className={`form-chip ${resultClass(result)}`}>{result}</span>
                    <span className="recent-match-copy">
                      <span>{formatDate(match.date)}</span>
                      <strong>{data.club} {match.teamScore} : {match.opponentScore} {match.opponent}</strong>
                    </span>
                  </button>
                );
              })}
              {!displayedRecentMatches.length ? <p className="season-empty">아직 등록된 경기 기록이 없습니다.</p> : null}
            </div>
            <div className="mobile-recent-form">
              <div className="form-row">
                {displayedRecentMatches.map((match) => {
                  const result = getResult(match);

                  return (
                    <button
                      type="button"
                      className={`form-chip ${resultClass(result)} ${selectedRecentMatch?.id === match.id ? 'active' : ''}`}
                      aria-label={`${formatDate(match.date)} ${result}`}
                      aria-pressed={selectedRecentMatch?.id === match.id}
                      onClick={() => setSelectedRecentMatchId(match.id)}
                      key={match.id}
                    >
                      {result}
                    </button>
                  );
                })}
              </div>
              {selectedRecentMatch ? (
                <div className="match-line">
                  <span>{formatDate(selectedRecentMatch.date)}</span>
                  <strong>{data.club} {selectedRecentMatch.teamScore} : {selectedRecentMatch.opponentScore} {selectedRecentMatch.opponent}</strong>
                </div>
              ) : null}
            </div>
          </article>

          <article className="panel-card scoring-card">
            <SectionTitle eyebrow="Scoring Rank" title="득점 랭킹" />
            <div className="rank-tabs" role="tablist" aria-label="랭킹 종류">
              {RANK_METRICS.map((metric) => (
                <button
                  type="button"
                  className={rankingMetric === metric.key ? 'active' : ''}
                  aria-selected={rankingMetric === metric.key}
                  onClick={() => setRankingMetric(metric.key)}
                  key={metric.key}
                >
                  {metric.label}
                </button>
              ))}
            </div>
            {rankingRows.map((row) => (
              <div className="rank-line" key={row.id}>
                <span>{row.rank}</span>
                <b><PlayerName player={row} onClick={() => setSelectedPlayerId(row.id)} /></b>
                <div className="rank-track"><i style={{ width: `${(row.rankValue / topRankingValue) * 100}%` }} /></div>
                <em>{formatRankValue(row.rankValue, rankingMetric)}</em>
              </div>
            ))}
            {!rankingRows.length ? <p className="season-empty">아직 등록된 득점 기록이 없습니다.</p> : null}
          </article>
        </section>

        <section className="report-section">
          <div className="season-total-head">
            <SectionTitle
              eyebrow="Season Total"
              title={selectedSeason === ALL_SEASONS ? '전체 누적 스탯' : `${formatSeasonLabel(selectedSeason)} 누적 스탯`}
            />
            <button className="stats-info-button no-export" type="button" onClick={() => setIsStatsInfoOpen(true)} aria-haspopup="dialog">ⓘ 통계 기준</button>
          </div>
          <div className="table-panel">
            <table>
              <thead>
                <tr>
                  <th>순위</th>
                  <th>선수</th>
                  <th>포지션</th>
                  <th>경기</th>
                  <th>출석점수</th>
                  <th>득점</th>
                  <th>어시스트</th>
                  <th>공격포인트</th>
                  <th>득실마진</th>
                </tr>
              </thead>
              <tbody>
                {visibleSeasonRows.map((row, index) => (
                  <tr key={row.id}>
                    <td className="rank">#{index + 1}</td>
                    <td className="player"><PlayerName player={row} onClick={() => setSelectedPlayerId(row.id)} /></td>
                    <td>{row.position}</td>
                    <td>{row.matches}</td>
                    <td>{row.attendanceScore}</td>
                    <td>{row.goals}</td>
                    <td>{row.assists}</td>
                    <td className="highlight">{row.points}</td>
                    <td className={row.plusMinus >= 0 ? 'positive' : 'negative'}>{formatSigned(row.plusMinus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="report-section match-section" ref={matchSectionRef}>
          <div className="match-section-head">
            <SectionTitle eyebrow="Match Detail" title="특정일 경기 정보" />
            <label className="match-filter">
              <span>경기일정</span>
              <select
                value={selectedMatch?.id ?? ''}
                onChange={(event) => {
                  setSelectedMatchId(event.target.value);
                  setActiveMatchTab('summary');
                }}
              >
                {allMatchesNewestFirst.map((match) => (
                  <option value={match.id} key={match.id}>
                    {isInternalMatch(match) ? '[자체전]' : '[매치]'} {formatDate(match.date)} · {match.venue}{isInternalMatch(match) ? '' : ` · ${match.opponent}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selectedMatch ? (
            <>
          <div className="match-tabs no-export" role="tablist" aria-label="모바일 경기 상세 탭">
            <button type="button" className={activeMatchTab === 'summary' ? 'active' : ''} onClick={() => setActiveMatchTab('summary')}>
              경기 요약
            </button>
            <button type="button" className={activeMatchTab === 'quarters' ? 'active' : ''} onClick={() => setActiveMatchTab('quarters')}>
              쿼터 기록
            </button>
            <button type="button" className={activeMatchTab === 'players' ? 'active' : ''} onClick={() => setActiveMatchTab('players')}>
              개인 기록
            </button>
            <button type="button" className={activeMatchTab === 'reviews' ? 'active' : ''} onClick={() => setActiveMatchTab('reviews')}>
              경기 분석
            </button>
          </div>

          <div className={`match-header match-tab-panel ${isInternalMatch(selectedMatch) ? 'internal-match-header' : ''} ${activeMatchTab === 'summary' ? 'active' : ''}`}>
            <div>
              <span>{formatDate(selectedMatch.date)}</span>
              <h2>{isInternalMatch(selectedMatch) ? selectedMatch.title : `${data.club} vs ${selectedMatch.opponent}`}</h2>
              {isInternalMatch(selectedMatch) ? (
                <>
                  <p className="internal-match-score">A팀 {selectedMatch.teamScore} : {selectedMatch.opponentScore} B팀</p>
                  <p className="internal-match-venue">{selectedMatch.venue}</p>
                </>
              ) : (
                <p>{selectedMatch.venue} | 최종 스코어 {selectedMatch.teamScore} : {selectedMatch.opponentScore}</p>
              )}
            </div>
            <strong className={`${resultClass(getResult(selectedMatch))} ${isInternalMatch(selectedMatch) ? 'internal-result' : ''}`}>{getResult(selectedMatch)}</strong>
          </div>

          <div className={`quarter-strip match-tab-panel ${activeMatchTab === 'quarters' ? 'active' : ''}`} aria-label="쿼터별 결과">
            {selectedMatch.quarters.map((quarter) => (
              <QuarterCard quarter={quarter} players={data.players} internal={isInternalMatch(selectedMatch)} key={quarter.label} />
            ))}
          </div>

          <div className={`table-panel match-stats-panel match-tab-panel ${activeMatchTab === 'players' ? 'active' : ''}`}>
            <table className={`match-stats-table ${isInternalMatch(selectedMatch) ? 'internal-match-stats-table' : ''}`}>
              <thead>
                {isInternalMatch(selectedMatch) ? (
                  <tr>
                    <th>선수</th><th>팀</th><th>득점</th><th>어시스트</th><th>공격포인트</th><th>출전쿼터</th><th>득실마진</th>
                  </tr>
                ) : (
                  <tr>
                    <th>선수</th><th>포지션</th><th>출석점수</th><th>득점</th><th>어시스트</th><th>공격포인트</th><th>출전쿼터</th><th>득실마진</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {selectedMatchPlayers.map((player) => {
                  const stat = selectedMatch.playerStats[player.id] ?? {};
                  const points = (stat.goals ?? 0) + (stat.assists ?? 0);
                  const plusMinus = getPlusMinusFromAppearances(selectedMatch, stat.appearances);

                  if (isInternalMatch(selectedMatch)) {
                    return (
                      <tr key={player.id}>
                        <td className="player"><PlayerName player={player} onClick={() => setSelectedPlayerId(player.id)} /></td>
                        <td><span className={`internal-team-badge team-${stat.team.toLowerCase()}`}>{stat.team}팀</span></td>
                        <td>{stat.goals}</td>
                        <td>{stat.assists}</td>
                        <td className="highlight">{points}</td>
                        <td>—</td>
                        <td>—</td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={player.id}>
                      <td className="player"><PlayerName player={player} onClick={() => setSelectedPlayerId(player.id)} /></td>
                      <td>{player.position}</td>
                      <td>{stat.attendanceScore ?? 0}</td>
                      <td>{stat.goals ?? 0}</td>
                      <td>{stat.assists ?? 0}</td>
                      <td className="highlight">{points}</td>
                      <td><AppearanceDots appearances={stat.appearances} goalkeeperAppearances={stat.goalkeeperAppearances} total={selectedMatch.quarters.length} /></td>
                      <td className={plusMinus >= 0 ? 'positive' : 'negative'}>{formatSigned(plusMinus)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <MatchAnalysis
            analysis={selectedMatchAnalysis}
            onPlayerClick={(playerId) => setSelectedPlayerId(playerId)}
            active={activeMatchTab === 'reviews'}
            key={selectedMatch.id}
          />
            </>
          ) : <p className="season-empty match-empty">아직 등록된 경기 기록이 없습니다.</p>}
        </section>

        <PlayerDetailModal detail={selectedPlayerDetail} seasonLabel={formatSeasonLabel(selectedSeason)} onClose={() => setSelectedPlayerId(null)} />
        {isStatsInfoOpen ? <StatsInfoModal onClose={() => setIsStatsInfoOpen(false)} /> : null}
      </main>
    </div>
  );
}

function MetricCard({ icon, label, value, valueClassName = '', note, tone }) {
  return (
    <article className={`metric-card ${tone}`}>
      <span className="metric-icon">{icon}</span>
      <div>
        <p>{label}</p>
        <strong className={valueClassName}>{value}</strong>
        <em>{note}</em>
      </div>
    </article>
  );
}

function SectionTitle({ eyebrow, title }) {
  return (
    <div className="section-title">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  );
}

function ResultBar({ label, value, total, tone }) {
  const percent = total ? Math.round((value / total) * 100) : 0;

  return (
    <div className="result-bar">
      <span>{label}</span>
      <div><i className={tone} style={{ width: `${percent}%` }} /></div>
      <b>{value}</b>
      <em>{percent}%</em>
    </div>
  );
}

function StatBlock({ label, value }) {
  return (
    <div className="stat-block">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function QuarterCard({ quarter, players, internal = false }) {
  const margin = quarter.for - quarter.against;

  if (internal) {
    const playersById = Object.fromEntries(players.map((player) => [player.id, player]));
    return (
      <article className="quarter-card internal-quarter-card">
        <div className="quarter-title"><span>{quarter.label}</span><em>A : B</em></div>
        <strong>{quarter.for} : {quarter.against}</strong>
        <div className="internal-quarter-teams">
          {['A', 'B'].map((team) => (
            <div className={`internal-quarter-team team-${team.toLowerCase()}`} key={team}>
              <b>{team}팀</b>
              {Object.entries(quarter.teamStats[team]).length ? Object.entries(quarter.teamStats[team]).map(([playerId, [goals, assists]]) => (
                <span key={playerId}>{playersById[playerId]?.name ?? playerId} {goals}골 · {assists}도움</span>
              )) : <span>기록 없음</span>}
            </div>
          ))}
        </div>
      </article>
    );
  }

  return (
    <article className="quarter-card">
      <div className="quarter-title">
        <span>{quarter.label}</span>
        <em>{quarter.cumulativeScore}</em>
      </div>
      <strong>{quarter.for} : {quarter.against}</strong>
      <p className={margin >= 0 ? 'positive' : 'negative'}>{formatSigned(margin)}</p>
      <div className="lineup">
        {quarter.players.join(' · ')}
        {quarter.goalkeeper ? <span className="quarter-goalkeeper">GK · {quarter.goalkeeper}</span> : null}
      </div>
      <div className="event-list">
        {quarter.events.map((event, index) => (
          <EventRow event={event} key={`${quarter.label}-${index}`} />
        ))}
      </div>
    </article>
  );
}

function EventRow({ event }) {
  if (event.type === 'against') {
    return (
      <div className="event-row against">
        <span className="event-icon">실</span>
        <b>실점</b>
      </div>
    );
  }

  return (
    <div className="event-row">
      <span className="event-icon goal">G</span>
      <b>{event.scorer}</b>
      {event.assist ? (
        <>
          <span className="event-icon assist">A</span>
          <b>{event.assist}</b>
        </>
      ) : null}
    </div>
  );
}

function AppearanceDots({ appearances = [], goalkeeperAppearances = [], total = 8 }) {
  const dots = Array.from({ length: total }, (_, index) => Boolean(appearances[index]));
  const playedCount = dots.filter(Boolean).length;
  const goalkeeperCount = goalkeeperAppearances.filter(Boolean).length;

  return (
    <div className="appearance-cell" aria-label={`총 ${playedCount}쿼터 출전${goalkeeperCount ? `, 골키퍼 ${goalkeeperCount}쿼터` : ''}`}>
      <b>{playedCount}쿼터{goalkeeperCount ? ` · GK ${goalkeeperCount}Q` : ''}</b>
      <div className="appearance-dots" style={{ '--quarter-count': total }}>
        {dots.map((played, index) => (
          <span
            className={played ? 'appearance-dot played' : 'appearance-dot missed'}
            title={`${index + 1}쿼터 ${played ? '출전' : '미출전'}`}
            aria-label={`${index + 1}쿼터 ${played ? '출전' : '미출전'}`}
            key={index}
          />
        ))}
      </div>
    </div>
  );
}

function PlayerName({ player, onClick }) {
  const content = (
    <>
      {player.name}
      {player.guest ? <span className="guest-badge">용병</span> : null}
    </>
  );

  if (onClick) {
    return (
      <button className="player-name-button player-with-badge" type="button" onClick={onClick}>
        {content}
      </button>
    );
  }

  return <span className="player-with-badge">{content}</span>;
}

const REVIEW_COLLAPSE_THRESHOLD = 120;
const REVIEW_PREVIEW_LENGTH = 92;
const MATCH_REVIEW_COLLAPSE_THRESHOLD = 200;

function MatchAnalysis({ analysis, onPlayerClick, active }) {
  const [isMatchReviewExpanded, setIsMatchReviewExpanded] = useState(false);
  const [expandedPlayerIds, setExpandedPlayerIds] = useState([]);
  const [expandedTeams, setExpandedTeams] = useState([]);
  const { matchReview, playerReviews: reviews, teamReviews, nextMatchPlan } = analysis;
  const hasAnalysis = Boolean(matchReview || reviews.length || teamReviews.length || nextMatchPlan);
  const isLongMatchReview = (matchReview?.paragraphs.join('').length ?? 0) > MATCH_REVIEW_COLLAPSE_THRESHOLD;

  function togglePlayerReview(playerId) {
    setExpandedPlayerIds((current) => (
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId]
    ));
  }

  function toggleTeamReviews(team) {
    setExpandedTeams((current) => (
      current.includes(team)
        ? current.filter((item) => item !== team)
        : [...current, team]
    ));
  }

  return (
    <section className={`match-analysis match-tab-panel ${active ? 'active' : ''}`}>
      <SectionTitle eyebrow="Match Analysis" title="경기 분석" />
      {!hasAnalysis ? <p className="analysis-empty">아직 등록된 경기 분석이 없습니다.</p> : null}

      {matchReview ? (
        <section className="analysis-block match-review-block">
          <AnalysisHeading eyebrow="Match Review" title="경기 총평" />
          <h4>{matchReview.title}</h4>
          <strong className="analysis-score">{matchReview.result}</strong>
          <div className={`analysis-copy ${isLongMatchReview && !isMatchReviewExpanded ? 'mobile-collapsed' : ''}`}>
            {matchReview.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
          {isLongMatchReview ? (
            <button className="analysis-toggle match-review-toggle" type="button" onClick={() => setIsMatchReviewExpanded((current) => !current)}>
              {isMatchReviewExpanded ? '접기' : '총평 전체 보기'}
            </button>
          ) : null}
        </section>
      ) : null}

      {teamReviews.length ? (
        <section className="analysis-block internal-team-reviews-block">
          <AnalysisHeading eyebrow="Team Reviews" title="팀별 총평" />
          <div className="internal-team-review-grid">
            {teamReviews.map((teamReview) => {
              const isExpanded = expandedTeams.includes(teamReview.team);
              return (
                <article className={`internal-team-review-card team-${teamReview.team.toLowerCase()}`} key={teamReview.team}>
                  <header><span>{teamReview.team} TEAM</span><h4>{teamReview.title}</h4></header>
                  <div className="analysis-copy">
                    {teamReview.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                  </div>
                  <button className="internal-team-review-toggle" type="button" aria-expanded={isExpanded} onClick={() => toggleTeamReviews(teamReview.team)}>
                    {teamReview.team === 'A' ? '🔵' : '🔴'} {teamReview.team}팀 선수별 평가 {isExpanded ? '접기 ▲' : '펼치기 ▼'}
                  </button>
                  {isExpanded ? (
                    <div className="internal-player-review-list">
                      {teamReview.playerReviews.map(({ player, displayName, review, statLine }) => (
                        <article className="player-review-item" key={player.id}>
                          <h3><PlayerName player={{ ...player, name: displayName ?? player.name }} onClick={() => onPlayerClick(player.id)} /></h3>
                          <p className="player-review-stat">{statLine}</p>
                          <p className="player-review-text">{review}</p>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {reviews.length ? (
        <section className="analysis-block player-reviews-block">
          <AnalysisHeading eyebrow="Player Reviews" title="선수별 평가" />
          <div className="player-review-list">
            {reviews.map(({ player, review, statLine }) => {
              const isLongReview = review.length > REVIEW_COLLAPSE_THRESHOLD;
              const isExpanded = expandedPlayerIds.includes(player.id);
              const displayedReview = isLongReview && !isExpanded ? createReviewPreview(review) : review;

              return (
                <article className="player-review-item" key={player.id}>
                  <h3>
                    <PlayerName player={player} onClick={() => onPlayerClick(player.id)} />
                  </h3>
                  <p className="player-review-stat">{statLine}</p>
                  <p className="player-review-text">{displayedReview}</p>
                  {isLongReview ? (
                    <button className="analysis-toggle" type="button" onClick={() => togglePlayerReview(player.id)}>
                      {isExpanded ? '접기 ▲' : '자세히 보기 ▼'}
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {nextMatchPlan ? (
        <section className="analysis-block next-match-plan-block">
          <AnalysisHeading eyebrow="Next Match Plan" title="다음 맞대결 운영 방향" />
          <h4>{nextMatchPlan.title}</h4>
          <div className="analysis-copy">
            {nextMatchPlan.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
        </section>
      ) : null}
    </section>
  );
}

function AnalysisHeading({ eyebrow, title }) {
  return (
    <header className="analysis-heading">
      <span>{eyebrow}</span>
      <h3>{title}</h3>
    </header>
  );
}

function createReviewPreview(review) {
  if (review.length <= REVIEW_PREVIEW_LENGTH) return review;
  return `${review.slice(0, REVIEW_PREVIEW_LENGTH).trim()}…`;
}

function StatsInfoModal({ onClose }) {
  return (
    <div className="stats-info-overlay no-export" role="presentation" onClick={onClose}>
      <article className="stats-info-modal" role="dialog" aria-modal="true" aria-labelledby="stats-info-title" onClick={(event) => event.stopPropagation()}>
        <header>
          <div><span>STAT POLICY</span><h2 id="stats-info-title">MAD FC 누적 스탯 반영 기준</h2></div>
          <button type="button" onClick={onClose} aria-label="통계 반영 기준 닫기">×</button>
        </header>
        <section><h3>① 경기 수</h3><p>외부전과 자체전 모두 포함합니다. 정식 회원이 실제 참석한 경기만 인정하며, 한 경기당 1회로 계산합니다.</p></section>
        <section>
          <h3>② 출석점수</h3><p>외부전과 자체전 모두 포함합니다.</p>
          <ul><li>정상출석: 3점</li><li>불참투표 후 참석변경: 2점</li><li>지각: 1점</li><li>불참: 0점</li></ul>
          <p>용병은 출석점수 집계에서 제외합니다.</p>
        </section>
        <section><h3>③ 공격 기록</h3><p>득점, 어시스트, 공격포인트 및 득실마진은 외부전 기록만 반영합니다.</p><p>자체전 공격 기록은 자체전 경기 상세 페이지에서 별도로 확인할 수 있습니다.</p></section>
        <section><h3>④ 경기당 평균</h3><p>경기당 평균 득점·어시스트·공격포인트는 외부전 경기 수를 기준으로 계산합니다.</p></section>
        <button className="stats-info-close" type="button" onClick={onClose}>닫기</button>
      </article>
    </div>
  );
}

function PlayerDetailModal({ detail, seasonLabel, onClose }) {
  if (!detail) return null;

  const { player, season, totalQuarters, matches } = detail;
  const stats = [
    { label: '출석', value: season.attendanceScore },
    { label: '득점', value: season.goals },
    { label: '어시스트', value: season.assists },
    { label: '공격P', value: season.points },
    { label: '출전쿼터', value: totalQuarters },
    { label: '득실마진', value: formatSigned(season.plusMinus), tone: season.plusMinus >= 0 ? 'positive' : 'negative' },
  ];

  return (
    <div className="player-modal-overlay no-export" role="presentation" onClick={onClose}>
      <article className="player-modal" role="dialog" aria-modal="true" aria-label={`${player.name} 선수 상세 기록`} onClick={(event) => event.stopPropagation()}>
        <header className="player-modal-head">
          <div>
            <div className="player-modal-name">
              <h2>{player.name}</h2>
              {player.guest ? <span className="guest-badge">용병</span> : null}
            </div>
            <span>{seasonLabel}</span>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="선수 상세 닫기">×</button>
        </header>

        <div className="player-summary-grid">
          {stats.map((stat) => (
            <div className="player-summary-item" key={stat.label}>
              <span>{stat.label}</span>
              <strong className={stat.tone ?? ''}>{stat.value}</strong>
            </div>
          ))}
        </div>

        <section className="player-match-list">
          <h3>경기별 기록</h3>
          {matches.map((match) => (
            <article className="player-match-row" key={match.id}>
              <div className="player-match-title">
                <div>
                  <span>{formatShortDate(match.date)}</span>
                  <strong>vs {match.opponent}</strong>
                </div>
                <em className={resultClass(match.result)}>{match.result}</em>
              </div>
              <div className="player-match-stats">
                <span>{match.goals}골</span>
                <span>{match.assists}도움</span>
                <span>{match.points}P</span>
                <span>{match.quarters}쿼터</span>
                <strong className={match.plusMinus >= 0 ? 'positive' : 'negative'}>{formatSigned(match.plusMinus)}</strong>
              </div>
            </article>
          ))}
          {!matches.length ? <p className="season-empty">해당 시즌의 경기 기록이 없습니다.</p> : null}
        </section>
      </article>
    </div>
  );
}

function buildMatchAnalysis(match, matchPlayers, analysesByMatch) {
  const analysis = analysesByMatch[match.id] ?? {};
  const reviews = analysis.playerReviews ?? {};
  const playerReviews = matchPlayers
    .map((player) => ({
      player,
      review: typeof reviews[player.id] === 'string' ? reviews[player.id].trim() : '',
      statLine: buildMatchStatLine(match, player.id),
    }))
    .filter(({ review }) => review.length > 0);
  const teamReviews = Object.entries(analysis.teamReviews ?? {}).map(([team, teamReview]) => ({
    team,
    title: teamReview.title,
    paragraphs: teamReview.paragraphs ?? [],
    playerReviews: Object.entries(teamReview.playerReviews ?? {}).map(([playerId, reviewData]) => {
      const player = matchPlayers.find((item) => item.id === playerId);
      const review = typeof reviewData === 'string' ? reviewData : reviewData.review;
      const displayName = typeof reviewData === 'string' ? null : reviewData.displayName;
      const stat = match.playerStats[playerId] ?? {};
      return player ? {
        player,
        displayName,
        review,
        statLine: `${stat.goals ?? 0}골 · ${stat.assists ?? 0}도움`,
      } : null;
    }).filter(Boolean),
  }));

  return {
    matchReview: analysis.matchReview ?? null,
    playerReviews,
    teamReviews,
    nextMatchPlan: analysis.nextMatchPlan ?? null,
  };
}

function buildMatchStatLine(match, playerId) {
  const stat = match.playerStats[playerId] ?? {};
  if (isInternalMatch(match) && !Array.isArray(stat.appearances)) {
    return `${stat.goals ?? 0}골 · ${stat.assists ?? 0}어시 · 출전쿼터 — · 득실마진 —`;
  }
  const appearances = stat.appearances ?? [];
  const quarters = appearances.filter(Boolean).length;
  const plusMinus = getPlusMinusFromAppearances(match, appearances);

  return `${stat.goals ?? 0}골 · ${stat.assists ?? 0}어시 · ${quarters}쿼터 · 득실마진 ${formatSigned(plusMinus)}`;
}

export function buildSummary(data) {
  return data.matches.filter((match) => !isInternalMatch(match)).reduce(
    (acc, match) => {
      const result = getResult(match);

      acc.matches += 1;
      acc.goalsFor += match.teamScore;
      acc.goalsAgainst += match.opponentScore;
      acc.goalDiff += match.teamScore - match.opponentScore;
      acc.wins += result === '승' ? 1 : 0;
      acc.draws += result === '무' ? 1 : 0;
      acc.losses += result === '패' ? 1 : 0;
      return acc;
    },
    { matches: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, wins: 0, draws: 0, losses: 0 },
  );
}

export function buildSeasonStats(data) {
  const rows = data.players.map((player) => ({
    ...player,
    matches: 0,
    externalMatches: 0,
    internalMatches: 0,
    attendanceScore: 0,
    externalAttendanceScore: 0,
    internalAttendanceScore: 0,
    goals: 0,
    assists: 0,
    points: 0,
    plusMinus: 0,
    averageGoals: 0,
    averageAssists: 0,
    averagePoints: 0,
  }));
  const rowsById = Object.fromEntries(rows.map((row) => [row.id, row]));
  const countedMatches = Object.fromEntries(rows.map((row) => [row.id, new Set()]));

  data.matches.filter((match) => !isInternalMatch(match)).forEach((match) => {
    Object.entries(match.playerStats).forEach(([playerId, stat]) => {
      const row = rowsById[playerId];
      if (!row) return;

      if (stat.appearances?.some(Boolean) && !countedMatches[playerId].has(match.id)) {
        row.matches += 1;
        row.externalMatches += 1;
        countedMatches[playerId].add(match.id);
      }
      row.attendanceScore += stat.attendanceScore ?? 0;
      row.externalAttendanceScore += stat.attendanceScore ?? 0;
      row.goals += stat.goals ?? 0;
      row.assists += stat.assists ?? 0;
      row.points += (stat.goals ?? 0) + (stat.assists ?? 0);
      row.plusMinus += getPlusMinusFromAppearances(match, stat.appearances);
    });
  });

  data.matches.filter(isInternalMatch).forEach((match) => {
    Object.entries(match.playerStats).forEach(([playerId, stat]) => {
      const row = rowsById[playerId];
      if (!row || row.guest || stat.attended !== true || countedMatches[playerId].has(match.id)) return;

      row.matches += 1;
      row.internalMatches += 1;
      row.attendanceScore += stat.attendanceScore ?? 0;
      row.internalAttendanceScore += stat.attendanceScore ?? 0;
      countedMatches[playerId].add(match.id);
    });
  });

  rows.forEach((row) => {
    if (!row.externalMatches) return;
    row.averageGoals = row.goals / row.externalMatches;
    row.averageAssists = row.assists / row.externalMatches;
    row.averagePoints = row.points / row.externalMatches;
  });

  return rows.sort((a, b) => b.points - a.points || b.goals - a.goals || b.plusMinus - a.plusMinus || a.name.localeCompare(b.name, 'ko-KR'));
}

function buildPlayerDetail(data, seasonRows, playerId) {
  const player = data.players.find((item) => item.id === playerId);
  const season = seasonRows.find((row) => row.id === playerId);

  if (!player || !season) return null;

  const matches = data.matches
    .filter((match) => !isInternalMatch(match))
    .map((match) => {
      const stat = match.playerStats[playerId];
      const appearances = stat?.appearances ?? [];

      if (!appearances.some(Boolean)) return null;

      const goals = stat.goals ?? 0;
      const assists = stat.assists ?? 0;
      const quarters = appearances.filter(Boolean).length;
      const plusMinus = getPlusMinusFromAppearances(match, appearances);

      return {
        id: match.id,
        date: match.date,
        opponent: match.opponent,
        result: getResult(match),
        goals,
        assists,
        points: goals + assists,
        quarters,
        plusMinus,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return {
    player,
    season,
    totalQuarters: matches.reduce((total, match) => total + match.quarters, 0),
    matches,
  };
}

function buildRankingRows(rows, metric) {
  let previousValue = null;
  let previousRank = 0;

  return rows
    .filter((row) => row[metric] > 0)
    .sort((a, b) => b[metric] - a[metric] || b.points - a.points || b.goals - a.goals || b.plusMinus - a.plusMinus || a.name.localeCompare(b.name, 'ko-KR'))
    .map((row, index) => {
      const rankValue = row[metric];
      const rank = rankValue === previousValue ? previousRank : index + 1;

      previousValue = rankValue;
      previousRank = rank;

      return {
        ...row,
        rank,
        rankValue,
      };
    });
}

function getPlusMinusFromAppearances(match, appearances = []) {
  return match.quarters.reduce((total, quarter, index) => {
    if (!appearances[index]) return total;
    return total + quarter.for - quarter.against;
  }, 0);
}

function getResult(match) {
  if (isInternalMatch(match)) {
    if (match.teamScore > match.opponentScore) return 'A팀 승';
    if (match.teamScore < match.opponentScore) return 'B팀 승';
    return '무승부';
  }
  if (match.teamScore > match.opponentScore) return '승';
  if (match.teamScore < match.opponentScore) return '패';
  return '무';
}

function resultClass(result) {
  if (result === '승' || result === 'A팀 승') return 'win';
  if (result === '패' || result === 'B팀 승') return 'loss';
  return 'draw';
}

function isInternalMatch(match) {
  return match?.matchType === 'internal';
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(dateString));
}

function formatShortDate(dateString) {
  return new Intl.DateTimeFormat('ko-KR', {
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(dateString));
}

function formatSigned(value) {
  return value > 0 ? `+${value}` : value;
}

function formatRankValue(value, metric) {
  if (metric === 'goals') return `${value}골`;
  if (metric === 'assists') return `${value}도움`;
  return `${value}P`;
}

function toFixed(value) {
  return Number.isFinite(value) ? value.toFixed(1) : '0.0';
}

export default App;
