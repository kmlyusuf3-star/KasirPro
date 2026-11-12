import { db } from '../src/lib/db.js';

type Station = 'BAR' | 'KITCHEN';
type ProductSeed = { name: string; category: string; price: number; station: Station; unitLabel: string; description?: string };
type BundleSeed = { name: string; price: number; description: string; components: { name: string; quantity: number }[] };

const products: ProductSeed[] = [
  { name: 'Indomie Goreng', category: 'Mie & Indomie', price: 12000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Indomie Kuah', category: 'Mie & Indomie', price: 12000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Indomie Double', category: 'Mie & Indomie', price: 18000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Mie Nyemek', category: 'Mie & Indomie', price: 17000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Mie Tek-Tek', category: 'Mie & Indomie', price: 18000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Telur', category: 'Topping', price: 4000, station: 'KITCHEN', unitLabel: 'pcs' },
  { name: 'Kornet', category: 'Topping', price: 5000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Sosis', category: 'Topping', price: 5000, station: 'KITCHEN', unitLabel: 'pcs' },
  { name: 'Bakso', category: 'Topping', price: 5000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nugget', category: 'Topping', price: 5000, station: 'KITCHEN', unitLabel: 'pcs' },
  { name: 'Ayam Crispy', category: 'Topping', price: 10000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Keju Slice', category: 'Topping', price: 4000, station: 'KITCHEN', unitLabel: 'lembar' },
  { name: 'Mozzarella', category: 'Topping', price: 8000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Telur Dadar', category: 'Nasi & Makanan', price: 10000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Telur Crispy', category: 'Nasi & Makanan', price: 18000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Kornet Telur', category: 'Nasi & Makanan', price: 20000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Goreng Kampung', category: 'Nasi & Makanan', price: 13000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Goreng Warkop Spesial', category: 'Nasi & Makanan', price: 16000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Ayam Crispy', category: 'Nasi & Makanan', price: 25000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Ayam Geprek', category: 'Nasi & Makanan', price: 25000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Ayam Teriyaki', category: 'Nasi & Makanan', price: 28000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Ayam Salted Egg', category: 'Nasi & Makanan', price: 30000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Kentang Goreng', category: 'Snack', price: 15000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Tempe Mendoan', category: 'Snack', price: 12000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Tahu Crispy', category: 'Snack', price: 12000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Cireng Rujak', category: 'Snack', price: 15000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Pisang Goreng Keju', category: 'Snack', price: 18000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Onion Ring', category: 'Snack', price: 15000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Chicken Popcorn', category: 'Snack', price: 20000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Kulit Ayam Crispy', category: 'Snack', price: 18000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Mix Platter', category: 'Snack', price: 35000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Kapal Api Special', category: 'Kopi Sachet Warkop', price: 7000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Kapal Api Grande', category: 'Kopi Sachet Warkop', price: 9000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'ABC Susu', category: 'Kopi Sachet Warkop', price: 8000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'ABC Mocca', category: 'Kopi Sachet Warkop', price: 8000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Good Day Cappuccino', category: 'Kopi Sachet Warkop', price: 10000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Good Day Freeze', category: 'Kopi Sachet Warkop', price: 10000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Good Day Caribbean Nut', category: 'Kopi Sachet Warkop', price: 10000, station: 'BAR', unitLabel: 'gelas', description: 'Nama pada dokumen tertulis Carrebian Nut.' },
  { name: 'Torabika Susu', category: 'Kopi Sachet Warkop', price: 8000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Torabika Cappuccino', category: 'Kopi Sachet Warkop', price: 10000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Indocafe Coffeemix', category: 'Kopi Sachet Warkop', price: 10000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Indocafe Cappuccino', category: 'Kopi Sachet Warkop', price: 12000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Espresso', category: 'Coffee Shop', price: 15000, station: 'BAR', unitLabel: 'shot' },
  { name: 'Americano', category: 'Coffee Shop', price: 18000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Cappuccino', category: 'Coffee Shop', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Cafe Latte', category: 'Coffee Shop', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Vanilla Latte', category: 'Coffee Shop', price: 28000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Caramel Latte', category: 'Coffee Shop', price: 28000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Mocha', category: 'Coffee Shop', price: 30000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Es Kopi Susu Aren', category: 'Coffee Shop', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Matcha Latte', category: 'Non Coffee', price: 28000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Chocolate Latte', category: 'Non Coffee', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Red Velvet', category: 'Non Coffee', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Taro Latte', category: 'Non Coffee', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Thai Tea', category: 'Non Coffee', price: 18000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Teh Tarik', category: 'Non Coffee', price: 18000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Lychee Tea', category: 'Non Coffee', price: 20000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Lemon Tea', category: 'Non Coffee', price: 18000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Indomie Ayam Crispy Sambal Matah', category: 'Signature Food', price: 28000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Indomie Carbonara Chicken', category: 'Signature Food', price: 30000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Nasi Ayam Crispy Warkop Special', category: 'Signature Food', price: 32000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Warkop Platter', category: 'Signature Food', price: 45000, station: 'KITCHEN', unitLabel: 'porsi' },
  { name: 'Es Kopi Susu Warmindo', category: 'Signature Drink', price: 25000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Matcha Aren', category: 'Signature Drink', price: 30000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Kopi Pandan Aren', category: 'Signature Drink', price: 30000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Es Teh Gula Aren', category: 'Signature Drink', price: 15000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Es Teh', category: 'Minuman Hemat & Tambahan', price: 5000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Air Mineral Refill', category: 'Minuman Hemat & Tambahan', price: 3000, station: 'BAR', unitLabel: 'gelas' },
  { name: 'Es (Kopi Sachet)', category: 'Minuman Hemat & Tambahan', price: 2000, station: 'BAR', unitLabel: 'tambahan' },
  { name: 'Susu (Kopi Sachet)', category: 'Minuman Hemat & Tambahan', price: 3000, station: 'BAR', unitLabel: 'tambahan' },
];

const bundles: BundleSeed[] = [
  { name: 'Paket Anak Kos', price: 19000, description: 'Indomie Goreng, telur, dan Es Teh. Harga satuan Rp21.000.', components: [{ name: 'Indomie Goreng', quantity: 1 }, { name: 'Telur', quantity: 1 }, { name: 'Es Teh', quantity: 1 }] },
  { name: 'Paket Mie Nongkrong', price: 24000, description: 'Mie Nyemek dan Good Day Cappuccino. Harga satuan Rp27.000.', components: [{ name: 'Mie Nyemek', quantity: 1 }, { name: 'Good Day Cappuccino', quantity: 1 }] },
  { name: 'Paket Warkop Favorit', price: 19000, description: 'Nasi Goreng Warkop Spesial dan Es Teh. Harga satuan Rp21.000.', components: [{ name: 'Nasi Goreng Warkop Spesial', quantity: 1 }, { name: 'Es Teh', quantity: 1 }] },
  { name: 'Paket Coffee Break', price: 35000, description: 'Cafe Latte dan Kentang Goreng. Harga satuan Rp40.000.', components: [{ name: 'Cafe Latte', quantity: 1 }, { name: 'Kentang Goreng', quantity: 1 }] },
  { name: 'Paket Begadang', price: 32000, description: 'Indomie Double, Ayam Crispy, dan Kapal Api Special. Harga satuan Rp35.000.', components: [{ name: 'Indomie Double', quantity: 1 }, { name: 'Ayam Crispy', quantity: 1 }, { name: 'Kapal Api Special', quantity: 1 }] },
  { name: 'Paket Work From Cafe', price: 42000, description: 'Nasi Ayam Teriyaki, Americano, dan Air Mineral Refill. Harga satuan Rp49.000.', components: [{ name: 'Nasi Ayam Teriyaki', quantity: 1 }, { name: 'Americano', quantity: 1 }, { name: 'Air Mineral Refill', quantity: 1 }] },
  { name: 'Paket Berdua', price: 75000, description: '2 Nasi Ayam Crispy, 2 Es Teh, dan 1 Kentang Goreng. Minuman ditetapkan Es Teh agar isi paket dan harga jelas.', components: [{ name: 'Nasi Ayam Crispy', quantity: 2 }, { name: 'Es Teh', quantity: 2 }, { name: 'Kentang Goreng', quantity: 1 }] },
  { name: 'Paket Ramean (4 Orang)', price: 99000, description: '2 Nasi Goreng Kampung, 2 Indomie Goreng, Mix Platter, dan 4 Es Teh. Harga satuan Rp105.000.', components: [{ name: 'Nasi Goreng Kampung', quantity: 2 }, { name: 'Indomie Goreng', quantity: 2 }, { name: 'Mix Platter', quantity: 1 }, { name: 'Es Teh', quantity: 4 }] },
];

async function seedCatalog() {
  const categories = new Map<string, number>();
  for (const name of [...new Set([...products.map((product) => product.category), 'Paket Bundling'])]) {
    const existing = await db.orm.public.Category.first({ name });
    const category = existing ?? await db.orm.public.Category.create({ name, description: null, isActive: true });
    categories.set(name, category.id);
  }

  const menuIds = new Map<string, number>();
  for (const product of products) {
    const existing = await db.orm.public.MenuItem.first({ name: product.name });
    const menu = existing ?? await db.orm.public.MenuItem.create({
      name: product.name,
      description: product.description ?? null,
      price: product.price,
      categoryId: categories.get(product.category)!,
      station: product.station,
      imageUrl: null,
      isAvailable: true,
      isBundle: false,
      stockQuantity: null,
      unitLabel: product.unitLabel,
    });
    menuIds.set(product.name, menu.id);
  }

  for (const bundle of bundles) {
    const existing = await db.orm.public.MenuItem.first({ name: bundle.name });
    const menu = existing ?? await db.orm.public.MenuItem.create({
      name: bundle.name,
      description: bundle.description,
      price: bundle.price,
      categoryId: categories.get('Paket Bundling')!,
      station: 'KITCHEN',
      imageUrl: null,
      isAvailable: true,
      isBundle: true,
      stockQuantity: null,
      unitLabel: 'paket',
    });
    menuIds.set(bundle.name, menu.id);
    const existingComponents = await db.orm.public.BundleComponent.where({ bundleMenuId: menu.id }).all();
    if (!existingComponents.length) {
      await db.orm.public.BundleComponent.createAll(bundle.components.map((component) => {
        const componentMenuId = menuIds.get(component.name);
        if (!componentMenuId) throw new Error('Menu penyusun paket tidak ditemukan: ' + component.name);
        return { bundleMenuId: menu.id, componentMenuId, quantity: component.quantity };
      }));
    }
  }

  console.log('Katalog awal CafePro-X siap: ' + products.length + ' menu satuan, ' + bundles.length + ' paket.');
}

try {
  await seedCatalog();
} finally {
  await db.close();
}
