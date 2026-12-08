
const products = document.getElementById('products');
const categories = document.getElementById('categories');
const search = document.getElementById('search');
const details = document.getElementById('details');

async function getCategories() {

    const res = await apiFetch('/api/catalog/categories');

    if (!res) return;

    if (!res.ok) {
        showBanner('Could not load categories.');
        return;
    }

    const body = await res.json();

    for (const category of body.data) {

        const option = document.createElement('option');

        option.value = category.id;
        option.textContent = category.name;

        categories.appendChild(option);
    }
}

async function getProducts() {

    hideBanner();
    details.hidden = true;

    let url = '/api/catalog/products?';

    url += 'category_id=' + encodeURIComponent(categories.value);
    url += '&q=' + encodeURIComponent(search.value);

    const res = await apiFetch(url);

    products.innerHTML = '';

    if (!res) return;

    if (!res.ok) {
        showBanner('Could not load products.');
        return;
    }

    const body = await res.json();

    if (body.data.length === 0) {
        products.textContent = 'No products found.';
        return;
    }

    for (const product of body.data) {

        const card = document.createElement('div');
        card.className = 'card';

        const name = document.createElement('h3');
        name.textContent = product.name;

        const price = document.createElement('p');
        price.textContent = 'Price: $' + product.price;

        const stock = document.createElement('p');
        stock.textContent = 'Stock: ' + product.stock;

        const button = document.createElement('button');
        button.textContent = 'View Details';

        button.addEventListener('click', function () {
            showProduct(product.id);
        });

        card.appendChild(name);
        card.appendChild(price);
        card.appendChild(stock);
        card.appendChild(button);

        products.appendChild(card);
    }
}

async function showProduct(id) {

    hideBanner();
    details.hidden = true;

    const res = await apiFetch(
        '/api/catalog/products/' + id
    );

    if (!res) return;

    if (!res.ok) {
        showBanner('Could not load product details.');
        return;
    }

    const product = await res.json();

    details.innerHTML = '';

    const name = document.createElement('h2');
    name.textContent = product.name;

    const price = document.createElement('p');
    price.textContent = 'Price: $' + product.price;

    const stock = document.createElement('p');
    stock.textContent = 'Stock: ' + product.stock;

    const category = document.createElement('p');
    category.textContent = 'Category ID: ' + product.category_id;

    details.appendChild(name);
    details.appendChild(price);
    details.appendChild(stock);
    details.appendChild(category);

    details.hidden = false;
}

document.getElementById('search-button')
    .addEventListener('click', getProducts);

categories.addEventListener('change', getProducts);

async function startCatalog() {
    await getCategories();
    await getProducts();
}

startCatalog();
