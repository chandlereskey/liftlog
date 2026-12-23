# Zepp reference exports

The original user-provided CSV files are stored in `zepp-samples/` locally. They contain personal fitness and health data and are excluded from Git.

| Export | Columns |
| --- | --- |
| SPORT | type, startTime, sportTime(s), maxPace(/meter), minPace(/meter), distance(m), avgPace(/meter), calories(kcal) |
| ACTIVITY | date, steps, distance, runDistance, calories |
| ACTIVITY_MINUTE | date, time, steps |
| ACTIVITY_STAGE | date, start, stop, distance, calories, steps |
| BODY | time, weight, height, bmi, fatRate, bodyWaterRate, boneMass, metabolism, muscleRate, visceralFat |
| HEALTH_DATA | date, time, arm, calf, chest, hip, thigh, waist |
| HEARTRATE | time, heartRate |
| HEARTRATE_AUTO | date, time, heartRate |
| SLEEP | date, deepSleepTime, shallowSleepTime, wakeTime, start, stop, REMTime, naps |
| SLEEP_MINUTE | date, time, stage, hr, respiratory_rate |

The workout importer recognizes SPORT summaries. Other exports are retained as references for future features. Zepp numeric sport type codes are displayed as provided until a verified mapping is available.
