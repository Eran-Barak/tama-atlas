// In-game foods are keyed by item ID. Field order matches the Young branches in the growth chart.
const FOOD_CELLS = {
  "land": [
    {
      "cell": "Meat",
      "description": "Small Meat & Big Meat",
      "icon": "land-0",
      "items": [
        {
          "id": 5004,
          "name": "Small Meat",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5003,
          "name": "Big Meat",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5021,
          "name": "Steak",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5004,
            "quantity": 3
          },
          "price": 600
        }
      ]
    },
    {
      "cell": "Carrot",
      "description": "Carrot & apple",
      "icon": "land-1",
      "items": [
        {
          "id": 5006,
          "name": "Carrot",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5005,
          "name": "Apple",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5023,
          "name": "Shredded Carrot",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5006,
            "quantity": 3
          },
          "price": 400
        },
        {
          "id": 5022,
          "name": "Apple Pie",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5005,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Worm",
      "description": "Worms & bugs",
      "icon": "land-2",
      "items": [
        {
          "id": 5008,
          "name": "Meal Worms",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5007,
          "name": "Meal Bugs",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ],
          "searchAliases": [
            "Meal Bugss"
          ]
        },
        {
          "id": 5024,
          "name": "Bug Cookie",
          "chartName": "Bug Biscuit",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5008,
            "quantity": 3
          },
          "price": 500,
          "searchAliases": [
            "Bug Biscut"
          ]
        }
      ]
    }
  ],
  "water": [
    {
      "cell": "Seafood",
      "description": "Shellfish & seafood",
      "icon": "water-0",
      "items": [
        {
          "id": 5010,
          "name": "Shellfish",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5009,
          "name": "Seafood",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5025,
          "name": "Fried Fish",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5009,
            "quantity": 3
          },
          "price": 800
        },
        {
          "id": 5026,
          "name": "Grilled Shellfish",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5010,
            "quantity": 3
          },
          "price": 600,
          "overviewName": "Grilled Fish"
        }
      ]
    },
    {
      "cell": "Seaweed",
      "description": "Red & green seaweed",
      "icon": "water-1",
      "items": [
        {
          "id": 5012,
          "name": "Red Seaweed",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5011,
          "name": "Green Seaweed",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5027,
          "name": "Seaweed Salad",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5012,
            "quantity": 3
          },
          "price": 400
        }
      ]
    },
    {
      "cell": "Shrimp / Plankton",
      "description": "Plankton & shrimp",
      "icon": "water-2",
      "items": [
        {
          "id": 5014,
          "name": "Meal Plankton",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5013,
          "name": "Meal Shrimp",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5028,
          "name": "Plankton Dumplings",
          "chartName": "Plankton Dumpling",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5014,
            "quantity": 3
          },
          "price": 300
        }
      ]
    }
  ],
  "sky": [
    {
      "cell": "Chicken",
      "description": "Pieces & whole chicken",
      "icon": "sky-0",
      "items": [
        {
          "id": 5016,
          "name": "Piece of Chicken",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5015,
          "name": "Whole Chicken",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5029,
          "name": "Chicken Steak",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5016,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Corn",
      "description": "Corn & cherries",
      "icon": "sky-1",
      "items": [
        {
          "id": 5020,
          "name": "Corn",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5019,
          "name": "Cherries",
          "chartName": "Cherry",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5032,
          "name": "Corn Flakes",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5020,
            "quantity": 3
          },
          "price": 500
        },
        {
          "id": 5031,
          "name": "Cherry Pie",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5019,
            "quantity": 3
          },
          "price": 600
        }
      ]
    },
    {
      "cell": "Syrup / Honey",
      "description": "Honey & flower syrups",
      "icon": "sky-2",
      "items": [
        {
          "id": 5018,
          "name": "Honey Syrup",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5017,
          "name": "Flower Syrup",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5030,
          "name": "Flower Drops",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5018,
            "quantity": 3
          },
          "price": 400
        }
      ]
    }
  ],
  "forest": [
    {
      "cell": "Peking Meat",
      "description": "Peking Meat & pork",
      "icon": "forest-0",
      "items": [
        {
          "id": 5057,
          "name": "Peking Meat",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5056,
          "name": "Chashu Pork",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5062,
          "name": "Warm Buns",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5056,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Bamboo Grass",
      "description": "Bamboo & sesame leaves",
      "icon": "forest-1",
      "items": [
        {
          "id": 5059,
          "name": "Sesame Leaves",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ],
          "otherPoints": 2
        },
        {
          "id": 5058,
          "name": "Bamboo Grass",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ],
          "otherPoints": 1
        },
        {
          "id": 5063,
          "name": "Bamboo Leaf Rice Cake",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5058,
            "quantity": 3
          },
          "price": 400
        },
        {
          "id": 5064,
          "name": "Sesame Pancake",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5059,
            "quantity": 3
          },
          "price": 600
        }
      ],
      "note": "The Forest and Jade charts give Sesame Leaves +1 and Bamboo Grass +2. The Japanese food table reverses them.",
      "otherLabel": "Japanese table",
      "otherSource": "pointTable",
      "fivePointTip": "Bamboo Leaf Rice Cake (+4) plus either leaf reaches five points under both readings."
    },
    {
      "cell": "Pomegranate",
      "description": "Pomegranate & persimmon",
      "icon": "forest-2",
      "items": [
        {
          "id": 5060,
          "name": "Persimmon",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ],
          "otherPoints": 2
        },
        {
          "id": 5061,
          "name": "Pomegranate",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ],
          "otherPoints": 1
        },
        {
          "id": 5065,
          "name": "Che Thai",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5061,
            "quantity": 3
          },
          "price": 500
        }
      ],
      "note": "Both illustrated charts and the Japanese food table give Persimmon +1 and Pomegranate +2. A Jade player saw only one cell after seven Pomegranates, and a reply lists the two fruit values in reverse.",
      "otherLabel": "Player report",
      "otherSource": "forestReport",
      "fivePointTip": "Che Thai (+4) plus either fruit reaches five points under both readings."
    }
  ],
  "tropical": [
    {
      "cell": "Tropical Meat",
      "description": "Tropical patty & steak",
      "icon": "tropical-0",
      "items": [
        {
          "id": 5067,
          "name": "Tropical Patty",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5066,
          "name": "Tropical Steak",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5072,
          "name": "Hawaiian Burger",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5067,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Tropical Fruit",
      "description": "Banana & tropical fruits",
      "icon": "tropical-1",
      "items": [
        {
          "id": 5069,
          "name": "Banana",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5068,
          "name": "Tropical Fruits",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5073,
          "name": "Fruit Jelly",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5068,
            "quantity": 3
          },
          "price": 600
        },
        {
          "id": 5074,
          "name": "Banana on a Stick",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5069,
            "quantity": 3
          },
          "price": 400
        }
      ]
    },
    {
      "cell": "Tropical Critter",
      "description": "Critters & butterflies",
      "icon": "tropical-2",
      "items": [
        {
          "id": 5071,
          "name": "Meal Critters",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5070,
          "name": "Butterfly Snacks",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5075,
          "name": "Butterfly Salad",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5070,
            "quantity": 3
          },
          "price": 500
        }
      ]
    }
  ],
  "ice": [
    {
      "cell": "Frozen Meat",
      "description": "Canned & frozen meat",
      "icon": "ice-0",
      "items": [
        {
          "id": 5077,
          "name": "Canned Meat",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5076,
          "name": "Frozen Meat",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5082,
          "name": "Beef Stroganoff",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5076,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Frozen Berry",
      "description": "Red berries & beet",
      "icon": "ice-1",
      "items": [
        {
          "id": 5081,
          "name": "Red Berries",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5080,
          "name": "Beet",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5084,
          "name": "Borscht",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5080,
            "quantity": 3
          },
          "price": 700
        },
        {
          "id": 5085,
          "name": "Hot Tea with Jam",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5081,
            "quantity": 3
          },
          "price": 500
        }
      ]
    },
    {
      "cell": "Frozen Seafood",
      "description": "Salmon roe & seafood",
      "icon": "ice-2",
      "items": [
        {
          "id": 5079,
          "name": "Salmon Roe",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5078,
          "name": "Northern Seafood",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ],
          "menuSpelling": "Northen Seafood"
        },
        {
          "id": 5083,
          "name": "Blinis",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5079,
            "quantity": 3
          },
          "price": 600
        }
      ]
    }
  ],
  "cosmic": [
    {
      "cell": "Sparkle",
      "description": "Sparkle fruit & berries",
      "icon": "cosmic-0",
      "items": [
        {
          "id": 5087,
          "name": "Sparkle Berry",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5086,
          "name": "Sparkle Fruit",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5092,
          "name": "Stargaze Pie",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5086,
            "quantity": 3
          },
          "price": 800
        },
        {
          "id": 5093,
          "name": "Zero-Gravity Juice",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5087,
            "quantity": 3
          },
          "price": 700
        }
      ]
    },
    {
      "cell": "Squiggle",
      "description": "Sausages & ham",
      "icon": "cosmic-1",
      "items": [
        {
          "id": 5089,
          "name": "Squiggle Sausages",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5088,
          "name": "Squiggle Ham",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5094,
          "name": "Invader Sandwich",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5088,
            "quantity": 3
          },
          "price": 600
        }
      ]
    },
    {
      "cell": "Whirly",
      "description": "Donuts & baumkuchen",
      "icon": "cosmic-2",
      "items": [
        {
          "id": 5091,
          "name": "Mobius Donut",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5090,
          "name": "Whirly Baumkuchen",
          "chartName": "Whirlwind Baumkuchen",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5095,
          "name": "Moonsault Donut",
          "chartName": "Moonwalk Donut",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5091,
            "quantity": 3
          },
          "price": 500
        }
      ]
    }
  ],
  "newtama": [
    {
      "cell": "Land Food",
      "description": "Carrot & meat",
      "icon": "newtama-0",
      "items": [
        {
          "id": 5006,
          "name": "Carrot",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5003,
          "name": "Big Meat",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5023,
          "name": "Shredded Carrot",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5006,
            "quantity": 3
          },
          "price": 400
        }
      ]
    },
    {
      "cell": "Water Food",
      "description": "Shellfish & seafood",
      "icon": "newtama-1",
      "items": [
        {
          "id": 5010,
          "name": "Shellfish",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5009,
          "name": "Seafood",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5025,
          "name": "Fried Fish",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5009,
            "quantity": 3
          },
          "price": 800
        },
        {
          "id": 5026,
          "name": "Grilled Shellfish",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5010,
            "quantity": 3
          },
          "price": 600,
          "overviewName": "Grilled Fish"
        }
      ]
    },
    {
      "cell": "Sky Food",
      "description": "Corn & chicken",
      "icon": "newtama-2",
      "items": [
        {
          "id": 5020,
          "name": "Corn",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5015,
          "name": "Whole Chicken",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5032,
          "name": "Corn Flakes",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5020,
            "quantity": 3
          },
          "price": 500
        }
      ]
    }
  ],
  "tama": [
    {
      "cell": "Curl",
      "description": "Strawberry & matsutake",
      "icon": "tama-0",
      "items": [
        {
          "id": 5107,
          "name": "Strawberry",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5106,
          "name": "Matsutake",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano"
          ]
        },
        {
          "id": 5112,
          "name": "Strawberry Tart",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5107,
            "quantity": 3
          },
          "price": 800
        }
      ]
    },
    {
      "cell": "Sparkl",
      "description": "Tomato & Tamadonuts",
      "icon": "tama-1",
      "items": [
        {
          "id": 5109,
          "name": "Tomato",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5108,
          "name": "Tamadonuts",
          "chartName": "Tama Donuts",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "spring"
          ]
        },
        {
          "id": 5113,
          "name": "Spaghetti",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5109,
            "quantity": 3
          },
          "price": 700
        }
      ]
    },
    {
      "cell": "Fluffy",
      "description": "Long roll & rice ball",
      "icon": "tama-2",
      "items": [
        {
          "id": 5111,
          "name": "Long Roll",
          "points": 1,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5110,
          "name": "Rice Ball",
          "points": 2,
          "type": "Ingredient",
          "hunt": [
            "volcano",
            "spring"
          ]
        },
        {
          "id": 5114,
          "name": "Rice Ball Lunch",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5110,
            "quantity": 3
          },
          "price": 600
        },
        {
          "id": 5115,
          "name": "Sandwich Roll",
          "points": 4,
          "type": "Prepared meal",
          "recipe": {
            "ingredient": 5111,
            "quantity": 3
          },
          "price": 500
        }
      ]
    }
  ]
};
