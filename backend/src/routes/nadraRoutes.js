const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/authMiddleware');

// ─────────────────────────────────────────────────────────────────────────────
// NADRA SIMULATION ENGINE
// As a student/developer, real NADRA API requires official ECP authorization.
// This simulation generates realistic data from the CNIC structure itself:
//   CNIC: PPPPP-SSSSSSS-G
//   PPPPP = Province/District code
//   SSSSSSS = Serial number (generates name seed)
//   G = Gender digit (1,3,5,7,9 = Male | 0,2,4,6,8 = Female)
// ─────────────────────────────────────────────────────────────────────────────

const PROVINCE_CODES = {
  '35': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '42': { en: 'Sindh',       ur: 'سندھ',           capital: 'Karachi'   },
  '21': { en: 'KPK',         ur: 'خیبرپختونخوا',   capital: 'Peshawar'  },
  '52': { en: 'Balochistan', ur: 'بلوچستان',       capital: 'Quetta'    },
  '61': { en: 'Islamabad',   ur: 'اسلام آباد',     capital: 'Islamabad' },
  '13': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '31': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '33': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '34': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '36': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '37': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
  '38': { en: 'Punjab',      ur: 'پنجاب',          capital: 'Lahore'    },
};

const MALE_NAMES = [
  { en: 'Muhammad Ali',      ur: 'محمد علی'       },
  { en: 'Ahmed Khan',        ur: 'احمد خان'       },
  { en: 'Usman Malik',       ur: 'عثمان ملک'      },
  { en: 'Bilal Hussain',     ur: 'بلال حسین'      },
  { en: 'Imran Shah',        ur: 'عمران شاہ'      },
  { en: 'Tariq Mehmood',     ur: 'طارق محمود'     },
  { en: 'Zahid Iqbal',       ur: 'زاہد اقبال'     },
  { en: 'Faisal Raza',       ur: 'فیصل رضا'       },
  { en: 'Sohail Ahmed',      ur: 'سہیل احمد'      },
  { en: 'Kamran Ashraf',     ur: 'کامران اشرف'    },
];

const FEMALE_NAMES = [
  { en: 'Ayesha Bibi',       ur: 'عائشہ بی بی'   },
  { en: 'Fatima Noor',       ur: 'فاطمہ نور'      },
  { en: 'Sana Malik',        ur: 'ثنا ملک'        },
  { en: 'Zainab Khan',       ur: 'زینب خان'       },
  { en: 'Mariam Hussain',    ur: 'مریم حسین'      },
  { en: 'Nadia Iqbal',       ur: 'نادیہ اقبال'    },
  { en: 'Hina Baig',         ur: 'حنا بیگ'        },
  { en: 'Amna Shah',         ur: 'آمنہ شاہ'       },
  { en: 'Rabia Yousaf',      ur: 'رابعہ یوسف'     },
  { en: 'Bushra Riaz',       ur: 'بشریٰ ریاض'     },
];

const FATHER_NAMES = [
  { en: 'Haji Muhammad Akram', ur: 'حاجی محمد اکرم' },
  { en: 'Ch. Ghulam Hussain',  ur: 'چودھری غلام حسین' },
  { en: 'Muhammad Yousaf',     ur: 'محمد یوسف'     },
  { en: 'Sardar Ali Khan',     ur: 'سردار علی خان' },
  { en: 'Abdul Rehman',        ur: 'عبدالرحمٰن'    },
  { en: 'Malik Asghar',        ur: 'ملک اصغر'      },
  { en: 'Khalid Mahmood',      ur: 'خالد محمود'    },
  { en: 'Rana Naseer',         ur: 'رانا نصیر'     },
];

const CONSTITUENCIES = [
  { code: 'NA-118', en: 'Lahore-I',         ur: 'لاہور-اول'        },
  { code: 'NA-53',  en: 'Islamabad-I',      ur: 'اسلام آباد-اول'  },
  { code: 'NA-236', en: 'Karachi Central',  ur: 'کراچی سینٹرل'    },
  { code: 'NA-7',   en: 'Peshawar-I',       ur: 'پشاور-اول'       },
  { code: 'NA-260', en: 'Quetta-I',         ur: 'کوئٹہ-اول'       },
  { code: 'NA-130', en: 'Lahore-XII',       ur: 'لاہور-بارہویں'   },
  { code: 'NA-247', en: 'Karachi West',     ur: 'کراچی مغرب'      },
  { code: 'NA-119', en: 'Lahore-II',        ur: 'لاہور-دوم'       },
];

const POLLING_STATIONS = [
  'Govt Boys High School Model Town',
  'Govt Girls High School F-8',
  'Punjab Public School Gulberg',
  'Govt Comprehensive High School G-10',
  'Army Public School Rawalpindi',
  'Karachi Grammar School Clifton',
  'Islamia College Peshawar',
  'Govt Degree College Quetta',
];

function seedFromCnic(cnic) {
  const digits = cnic.replace(/-/g, '');
  let seed = 0;
  for (let i = 0; i < digits.length; i++) {
    seed = (seed * 31 + parseInt(digits[i])) % 1000000;
  }
  return seed;
}

function generateNadraRecord(cnic, providedName = '', providedNameUr = '') {
  const parts   = cnic.split('-');
  const distCode = parts[0].substring(0, 2);
  const genderDigit = parseInt(parts[2]);
  const isMale   = genderDigit % 2 !== 0;
  const seed     = seedFromCnic(cnic);

  const province = PROVINCE_CODES[distCode] || PROVINCE_CODES['35'];
  const namePool = isMale ? MALE_NAMES : FEMALE_NAMES;
  const nameObj  = namePool[seed % namePool.length];
  const fatherObj = FATHER_NAMES[seed % FATHER_NAMES.length];
  const constituency = CONSTITUENCIES[seed % CONSTITUENCIES.length];
  const pollingStation = POLLING_STATIONS[seed % POLLING_STATIONS.length];

  // Use provided name if given, else generate from seed
  const finalNameEn = providedName   || nameObj.en;
  const finalNameUr = providedNameUr || nameObj.ur;

  // Generate DOB from serial digits
  const serial = parseInt(parts[1]);
  const year   = 1960 + (serial % 45);   // 1960–2004
  const month  = (seed % 12) + 1;
  const day    = (seed % 28) + 1;
  const dob    = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;

  return {
    cnic,
    name:            finalNameEn,
    name_ur:         finalNameUr,
    father_name:     fatherObj.en,
    father_name_ur:  fatherObj.ur,
    gender:          isMale ? 'MALE' : 'FEMALE',
    gender_ur:       isMale ? 'مرد' : 'عورت',
    date_of_birth:   dob,
    province:        province.en,
    province_ur:     province.ur,
    constituency:    `${constituency.code} ${constituency.en}`,
    constituency_ur: constituency.ur,
    constituency_code: constituency.code,
    polling_station: pollingStation,
    voter_id:        `ECP-${parts[0]}-${String(seed % 99999).padStart(5,'0')}`,
    status:          'ACTIVE',
    source:          'NADRA_SIMULATION_ENGINE',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/nadra/verify-cnic  (NO auth required — called during registration)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/verify-cnic', async (req, res, next) => {
  try {
    const { cnic, name = '', name_ur = '' } = req.body;

    // Simulate network delay (realistic feel)
    await new Promise(r => setTimeout(r, 900 + Math.random() * 600));

    if (!cnic || !/^\d{5}-\d{7}-\d{1}$/.test(cnic)) {
      return res.json({
        success: true,
        data: {
          verified:    false,
          cnic,
          message:     'Invalid CNIC format',
          message_ur:  'شناختی کارڈ کا فارمیٹ غلط ہے',
          source:      'NADRA_SIMULATION_ENGINE',
          timestamp:   new Date().toISOString(),
        }
      });
    }

    const record = generateNadraRecord(cnic, name, name_ur);

    res.json({
      success: true,
      data: {
        verified:    true,
        cnic,
        citizen:     record,
        message:     'CNIC verified in NADRA database',
        message_ur:  'شناختی کارڈ نادرا ڈیٹا بیس میں تصدیق شدہ ہے',
        source:      'NADRA_SIMULATION_ENGINE',
        note:        'This is a simulation. Real NADRA integration requires ECP authorization.',
        timestamp:   new Date().toISOString(),
      }
    });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/nadra/batch-verify  (Admin/RO only)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/batch-verify', protect, restrictTo('ADMIN','RETURNING_OFFICER'), async (req, res, next) => {
  try {
    const { cnics } = req.body;
    if (!Array.isArray(cnics) || cnics.length > 100) {
      return res.status(400).json({ success: false, message: 'Provide up to 100 CNICs' });
    }
    const results = cnics.map(cnic => ({
      cnic,
      verified: /^\d{5}-\d{7}-\d{1}$/.test(cnic),
      record:   /^\d{5}-\d{7}-\d{1}$/.test(cnic) ? generateNadraRecord(cnic) : null,
    }));
    res.json({
      success: true,
      data: {
        results,
        total:    cnics.length,
        verified: results.filter(r => r.verified).length,
      }
    });
  } catch (err) { next(err); }
});

module.exports = router;
