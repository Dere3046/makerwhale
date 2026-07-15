// ============ Crafting ============
class Crafting {
  constructor(inventory) {
    this.inv = inventory;
  }

  // Which recipes are available given nearby stations
  available(stations) {
    return Recipes.filter(r => {
      if (r.station && !stations.has(r.station)) return false;
      return true;
    });
  }

  canCraft(recipe) {
    for (const [item, n] of Object.entries(recipe.req)) {
      if (!this.inv.has(item, n)) return false;
    }
    return true;
  }

  craft(recipe) {
    if (!this.canCraft(recipe)) return false;
    for (const [item, n] of Object.entries(recipe.req)) {
      this.inv.remove(item, n);
    }
    this.inv.add(recipe.out, recipe.n);
    return true;
  }
}
