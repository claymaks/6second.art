export interface Category { t: string; items: string[] }

/** Every card is one category of 10 things to draw. */
export const CATS: Category[] = [
  { t: 'Pets', items: ['Dog', 'Cat', 'Hamster', 'Turtle', 'Fish', 'Snake', 'Lizard', 'Horse', 'Bird', 'Bunny'] },
  { t: 'In the kitchen', items: ['Toaster', 'Kettle', 'Whisk', 'Fridge', 'Spatula', 'Pan', 'Fork', 'Blender', 'Mug', 'Oven'] },
  { t: 'At the beach', items: ['Crab', 'Umbrella', 'Shell', 'Wave', 'Towel', 'Sandcastle', 'Surfboard', 'Gull', 'Bucket', 'Sun'] },
  { t: 'Weather', items: ['Cloud', 'Rain', 'Snowman', 'Lightning', 'Rainbow', 'Wind', 'Fog', 'Hail', 'Tornado', 'Sun'] },
  { t: 'Sports', items: ['Ball', 'Bat', 'Net', 'Skates', 'Goal', 'Helmet', 'Trophy', 'Whistle', 'Racket', 'Medal'] },
  { t: 'Fruit and veg', items: ['Banana', 'Apple', 'Carrot', 'Grapes', 'Pineapple', 'Pear', 'Corn', 'Cherry', 'Mushroom', 'Lemon'] },
  { t: 'On the road', items: ['Car', 'Bus', 'Bike', 'Truck', 'Traffic light', 'Tractor', 'Scooter', 'Taxi', 'Bridge', 'Tunnel'] },
  { t: 'Clothes', items: ['Hat', 'Sock', 'Glove', 'Scarf', 'Boot', 'Dress', 'Tie', 'Shorts', 'Jacket', 'Belt'] },
  { t: 'Music', items: ['Guitar', 'Drum', 'Piano', 'Trumpet', 'Violin', 'Microphone', 'Headphones', 'Note', 'Speaker', 'Harp'] },
  { t: 'Outer space', items: ['Rocket', 'Moon', 'Star', 'Planet', 'Alien', 'Comet', 'Astronaut', 'Satellite', 'Telescope', 'UFO'] },
  { t: 'On the farm', items: ['Cow', 'Pig', 'Sheep', 'Barn', 'Chicken', 'Egg', 'Fence', 'Goat', 'Hay', 'Duck'] },
  { t: 'Fairy tales', items: ['Castle', 'Dragon', 'Crown', 'Wand', 'Witch', 'Frog', 'Sword', 'Giant', 'Unicorn', 'Mermaid'] },
  { t: 'At school', items: ['Pencil', 'Book', 'Ruler', 'Desk', 'Clock', 'Backpack', 'Scissors', 'Globe', 'Bell', 'Glue'] },
  { t: 'Camping', items: ['Tent', 'Fire', 'Tree', 'Map', 'Torch', 'Mountain', 'Bear', 'Canoe', 'Owl', 'Compass'] },
  { t: 'Party time', items: ['Balloon', 'Cake', 'Candle', 'Present', 'Hat', 'Pizza', 'Popcorn', 'Confetti', 'Clown', 'Ice cream'] },
  { t: 'Around the house', items: ['Bed', 'Lamp', 'Chair', 'Door', 'Window', 'Bath', 'Sofa', 'Stairs', 'Key', 'Plant'] },
];

export const catByTitle = (t: string) => CATS.find((c) => c.t === t);
