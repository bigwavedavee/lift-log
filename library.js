// Built-in exercise list. Ids come from the names, so don't rename entries once they're in use.
const L = {
  Chest: 'Bench Press (Barbell);Bench Press (Dumbbell);Incline Bench Press (Barbell);Incline Bench Press (Dumbbell);Decline Bench Press;Bench Press (Smith Machine);Chest Press (Machine);Chest Fly (Cable);Chest Fly (Dumbbell);Pec Deck;Push Up;Chest Dip',
  Back: 'Deadlift (Barbell);Pull Up;Chin Up;Lat Pulldown;Close Grip Lat Pulldown;Bent Over Row (Barbell);One Arm Row (Dumbbell);Seated Cable Row;Chest Supported Row;T Bar Row;Straight Arm Pulldown;Rack Pull;Back Extension',
  Shoulders: 'Overhead Press (Barbell);Shoulder Press (Dumbbell);Shoulder Press (Machine);Arnold Press;Lateral Raise (Dumbbell);Lateral Raise (Cable);Front Raise;Rear Delt Fly (Dumbbell);Rear Delt Fly (Machine);Face Pull;Upright Row;Shrug (Dumbbell);Shrug (Barbell)',
  Arms: 'Bicep Curl (Barbell);Bicep Curl (Dumbbell);Bicep Curl (Cable);EZ Bar Curl;Hammer Curl;Preacher Curl;Incline Curl (Dumbbell);Concentration Curl;Triceps Pushdown;Triceps Rope Pushdown;Overhead Triceps Extension;Skull Crusher;Close Grip Bench Press;Triceps Dip;Wrist Curl',
  Legs: 'Squat (Barbell);Front Squat;Goblet Squat;Hack Squat;Leg Press;Bulgarian Split Squat;Lunge (Dumbbell);Walking Lunge;Step Up;Leg Extension;Lying Leg Curl;Seated Leg Curl;Romanian Deadlift (Barbell);Romanian Deadlift (Dumbbell);Sumo Deadlift;Hip Thrust (Barbell);Glute Bridge;Cable Kickback;Hip Abduction (Machine);Hip Adduction (Machine);Standing Calf Raise;Seated Calf Raise',
  Core: 'Crunch;Cable Crunch;Sit Up;Hanging Leg Raise;Hanging Knee Raise;Leg Raise;Russian Twist;Ab Wheel;Decline Crunch;Cable Woodchop',
  'Full body': 'Kettlebell Swing;Clean and Press;Power Clean;Thruster;Burpee;Trap Bar Deadlift;Turkish Get Up',
};
export const MUSCLES = [...Object.keys(L), 'Other'];
export const LIBRARY = Object.entries(L).flatMap(([muscle, s]) => s.split(';').map(name => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name, muscle,
})));
